#!/usr/bin/env python3
"""Generate per-beat ElevenLabs narration + word timestamps for the RecallRouter film.

Adapted from hack-whitecircle-halo/video/scripts/generate_narration.py.
- Key comes from the macOS Keychain service ELEVENLABS_API_KEY. It is never
  printed, logged or written anywhere.
- GET /v1/user/subscription runs FIRST; the script aborts unless
  can_extend_character_limit == false AND allowed_to_extend_character_limit == false
  AND remaining characters >= 2x the characters still to synthesize.
- Idempotent: beats whose mp3 + json already exist are skipped (no credits spent).
- Only word timings are stored (no raw API response).
"""
import base64
import datetime as dt
import json
import subprocess
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from beats import BEATS, beat_tts  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "audio" / "narration"
OUT.mkdir(parents=True, exist_ok=True)
QUOTA_LOG = OUT / "quota_log.json"

VOICE_ID = "cjVigY5qzO86Huf0OWal"  # Eric - Smooth, Trustworthy
MODEL_ID = "eleven_multilingual_v2"
VOICE_SETTINGS = {"stability": 0.6, "similarity_boost": 0.8, "style": 0.05, "use_speaker_boost": True, "speed": 1.0}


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
        "can_extend_character_limit": sub.get("can_extend_character_limit"),
        "allowed_to_extend_character_limit": sub.get("allowed_to_extend_character_limit"),
    }


def words_from_alignment(al: dict) -> list:
    words, cur, ws, we = [], [], None, None
    for ch, s, e in zip(al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]):
        if ch.isspace():
            if cur:
                words.append({"w": "".join(cur), "s": round(ws, 3), "e": round(we, 3)})
            cur, ws = [], None
        else:
            if ws is None:
                ws = s
            we = e
            cur.append(ch)
    if cur:
        words.append({"w": "".join(cur), "s": round(ws, 3), "e": round(we, 3)})
    return words


def main() -> None:
    todo = [b for b in BEATS if not ((OUT / f"{b['id']}.mp3").exists() and (OUT / f"{b['id']}.json").exists())]
    need = sum(len(beat_tts(b)) for b in todo)
    total = sum(len(beat_tts(b)) for b in BEATS)
    print(f"beats={len(BEATS)} to_synthesize={len(todo)} chars_needed={need} script_chars={total}")
    log = json.loads(QUOTA_LOG.read_text()) if QUOTA_LOG.exists() else {"runs": []}
    if not todo:
        print("nothing to do (all beats cached)")
        return
    key = get_key()
    before = subscription(key)
    print(f"quota before: count={before['character_count']} limit={before['character_limit']} "
          f"remaining={before['remaining']} can_extend={before['can_extend_character_limit']} "
          f"allowed_to_extend={before['allowed_to_extend_character_limit']}")
    if before["can_extend_character_limit"] is not False or before["allowed_to_extend_character_limit"] is not False:
        sys.exit("ABORT: overage extension is possible on this account; refusing to synthesize.")
    if before["remaining"] < 2 * need:
        sys.exit(f"ABORT: remaining {before['remaining']} < 2 x {need}")

    # Every run is logged, including one that fails partway: requests already
    # sent may be billed, so the entry records what was attempted and finished.
    done, attempted, error = [], [], None
    try:
        for b in todo:
            text = beat_tts(b)
            attempted.append({"id": b["id"], "chars": len(text)})
            req = urllib.request.Request(
                f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}/with-timestamps?output_format=mp3_44100_128",
                data=json.dumps({"text": text, "model_id": MODEL_ID, "voice_settings": VOICE_SETTINGS}).encode(),
                headers={"xi-api-key": key, "Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=120) as resp:
                res = json.loads(resp.read().decode())
            (OUT / f"{b['id']}.mp3").write_bytes(base64.b64decode(res["audio_base64"]))
            al = res.get("alignment") or res.get("normalized_alignment")
            words = words_from_alignment(al)
            (OUT / f"{b['id']}.json").write_text(json.dumps({"id": b["id"], "tts": text, "voice_id": VOICE_ID,
                                                             "model_id": MODEL_ID, "voice_settings": VOICE_SETTINGS,
                                                             "words": words}, indent=1) + "\n")
            done.append(b["id"])
            print(f"[ok] {b['id']} words={len(words)} expected={len(text.split())}")
    except Exception as exc:  # recorded by type only; never the request headers
        error = type(exc).__name__
        raise
    finally:
        try:
            after = subscription(key)
            print(f"quota after: count={after['character_count']} remaining={after['remaining']}")
        except Exception as exc:
            after = {"error": type(exc).__name__}
        entry = {"before": before, "after": after, "chars_requested": need, "beats": [b["id"] for b in todo],
                 "chars_attempted": sum(a["chars"] for a in attempted), "beats_completed": done}
        if error:
            entry["error"] = error
        log["runs"].append(entry)
        QUOTA_LOG.write_text(json.dumps(log, indent=1) + "\n")


if __name__ == "__main__":
    main()
