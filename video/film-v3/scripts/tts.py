#!/usr/bin/env python3
"""ElevenLabs narration for RecallRouter film v3 (George).

Key: macOS Keychain service ELEVENLABS_API_KEY (same mechanism as
video/remotion/scripts/gen_voice.py). Never printed, logged or written.

  python3 scripts/tts.py --balance          # read-only: GET /v1/user/subscription
  python3 scripts/tts.py                    # synthesize missing beats
  python3 scripts/tts.py --only s3 --force  # re-voice one beat

Guards (hard-stop account):
- aborts if the account can extend its character limit (overage possible);
- aborts if remaining < 2x the characters to synthesize;
- PHASE_CAP: total characters this phase may send (summed over quota_log.json runs).
Writes public/audio/<id>.mp3 and public/audio/<id>.json (word timings, pauses, loudness).
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import json
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG = ROOT / "narration.json"
OUT = ROOT / "public" / "audio"
LOG = OUT / "quota_log.json"
PHASE_CAP = 3000
SETTINGS = {"stability": 0.52, "similarity_boost": 0.78, "style": 0.08, "use_speaker_boost": True, "speed": 1.0}


def get_key() -> str:
    r = subprocess.run(["security", "find-generic-password", "-s", "ELEVENLABS_API_KEY", "-w"],
                       capture_output=True, text=True, check=True)
    return r.stdout.strip()


def subscription(key: str) -> dict:
    req = urllib.request.Request("https://api.elevenlabs.io/v1/user/subscription", headers={"xi-api-key": key})
    with urllib.request.urlopen(req, timeout=20) as resp:
        sub = json.loads(resp.read().decode())
    return {
        "checked_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "tier": sub.get("tier"),
        "character_count": int(sub["character_count"]),
        "character_limit": int(sub["character_limit"]),
        "remaining": int(sub["character_limit"]) - int(sub["character_count"]),
        "next_reset_unix": sub.get("next_character_count_reset_unix"),
        "can_extend_character_limit": sub.get("can_extend_character_limit"),
        "allowed_to_extend_character_limit": sub.get("allowed_to_extend_character_limit"),
    }


def words_from_alignment(al: dict) -> list[dict]:
    words, cur, s0, prev = [], "", None, 0.0
    for c, a, b in zip(al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]):
        if c.isspace():
            if cur:
                words.append({"w": cur, "start": round(s0, 3), "end": round(prev, 3)})
                cur = ""
            continue
        if not cur:
            s0 = a
        cur += c
        prev = b
    if cur:
        words.append({"w": cur, "start": round(s0, 3), "end": round(prev, 3)})
    return words


def measure(mp3: Path) -> dict:
    def vol() -> tuple[float, float]:
        e = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(mp3), "-af", "volumedetect", "-f", "null", "-"],
                           capture_output=True, text=True).stderr
        m1 = re.search(r"mean_volume:\s*([-\d.]+)", e)
        m2 = re.search(r"max_volume:\s*([-\d.]+)", e)
        return (float(m1.group(1)) if m1 else -18.0, float(m2.group(1)) if m2 else -1.0)

    mean_db, max_db = vol()
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp3)],
                               capture_output=True, text=True, check=True).stdout.strip())
    e = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(mp3), "-af", "silencedetect=n=-38dB:d=0.16", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r"silence_start:\s*([\d.]+)", e)]
    en = [float(x) for x in re.findall(r"silence_end:\s*([\d.]+)", e)]
    pauses = [{"start": round(a, 3), "end": round(b, 3), "mid": round((a + b) / 2, 3)} for a, b in zip(st, en)]
    return {"ffprobe_duration": round(dur, 3), "mean_volume_db": mean_db, "max_volume_db": max_db, "pauses": pauses}


def synth(key: str, voice_id: str, model_id: str, text: str, prev: str | None, nxt: str | None) -> dict:
    body = {"text": text, "model_id": model_id, "voice_settings": SETTINGS}
    if prev:
        body["previous_text"] = prev
    if nxt:
        body["next_text"] = nxt
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_192",
        data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=180) as resp:
        return json.loads(resp.read().decode())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--balance", action="store_true")
    ap.add_argument("--only")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--model")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(CFG.read_text())
    v, scenes = cfg["voice"], cfg["scenes"]
    log = json.loads(LOG.read_text()) if LOG.exists() else {"phase_cap": PHASE_CAP, "runs": []}
    key = get_key()
    before = subscription(key)
    print(f"balance: tier={before['tier']} character_count={before['character_count']} "
          f"character_limit={before['character_limit']} remaining={before['remaining']} "
          f"can_extend={before['can_extend_character_limit']} allowed_to_extend={before['allowed_to_extend_character_limit']}")
    if args.balance:
        return

    only = set(args.only.split(",")) if args.only else None
    todo = [s for s in scenes if (not only or s["id"] in only)
            and (args.force or not ((OUT / f"{s['id']}.mp3").exists() and (OUT / f"{s['id']}.json").exists()))]
    need = sum(len(s["say"]) for s in todo)
    spent = sum(r.get("chars_attempted", 0) for r in log["runs"])
    print(f"to_synthesize={[s['id'] for s in todo]} chars_needed={need} phase_spent={spent} phase_cap={PHASE_CAP}")
    if not todo:
        return
    if before["can_extend_character_limit"] is not False or before["allowed_to_extend_character_limit"] is not False:
        sys.exit("ABORT: overage extension possible on this account")
    if before["remaining"] < 2 * need:
        sys.exit(f"ABORT: remaining {before['remaining']} < 2 x {need}")
    if spent + need > PHASE_CAP:
        sys.exit(f"ABORT: phase cap {PHASE_CAP} would be exceeded ({spent} + {need})")

    model = args.model or v["model_id"]
    idx = {s["id"]: i for i, s in enumerate(scenes)}
    attempted, done, error, model_used = [], [], None, model
    try:
        for s in todo:
            i = idx[s["id"]]
            prev = scenes[i - 1]["say"] if i > 0 else None
            nxt = scenes[i + 1]["say"] if i + 1 < len(scenes) else None
            attempted.append({"id": s["id"], "chars": len(s["say"]), "model": model_used})
            try:
                res = synth(key, v["voice_id"], model_used, s["say"], prev, nxt)
            except urllib.error.HTTPError as he:
                detail = he.read().decode(errors="replace")[:300]
                if he.code in (400, 404, 422) and "model" in detail.lower() and model_used != v["fallback_model_id"] and not done:
                    print(f"model {model_used} rejected ({he.code}): {detail}")
                    model_used = v["fallback_model_id"]
                    attempted[-1]["rejected"] = True
                    attempted.append({"id": s["id"], "chars": len(s["say"]), "model": model_used})
                    res = synth(key, v["voice_id"], model_used, s["say"], prev, nxt)
                else:
                    raise
            mp3 = OUT / f"{s['id']}.mp3"
            mp3.write_bytes(base64.b64decode(res["audio_base64"]))
            al = res.get("alignment") or res.get("normalized_alignment")
            words = words_from_alignment(al)
            m = measure(mp3)
            char_end = round(float(al["character_end_times_seconds"][-1]), 3)
            (OUT / f"{s['id']}.json").write_text(json.dumps({
                "id": s["id"], "say": s["say"], "voice": v["name"], "voice_id": v["voice_id"], "model_id": model_used,
                "duration": max(char_end, m["ffprobe_duration"]), "char_end_duration": char_end, **m, "words": words,
            }, indent=1) + "\n")
            done.append(s["id"])
            print(f"[ok] {s['id']} {m['ffprobe_duration']:.2f}s words={len(words)} mean={m['mean_volume_db']}dB model={model_used}")
    except Exception as exc:
        error = type(exc).__name__
        raise
    finally:
        try:
            after = subscription(key)
            print(f"balance after: character_count={after['character_count']} remaining={after['remaining']}")
        except Exception as exc:
            after = {"error": type(exc).__name__}
        entry = {"before": before, "after": after, "chars_requested": need,
                 "chars_attempted": sum(a["chars"] for a in attempted), "attempts": attempted, "beats_completed": done}
        if error:
            entry["error"] = error
        log["runs"].append(entry)
        LOG.write_text(json.dumps(log, indent=1) + "\n")


if __name__ == "__main__":
    main()
