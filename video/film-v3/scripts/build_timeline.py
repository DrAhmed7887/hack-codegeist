#!/usr/bin/env python3
"""Compile per-beat ElevenLabs word timings into src/timeline.json + out/RecallRouter_v3.srt.

Adapted from reader-film-v2/build_timeline.py. Adds a pitch-preserving TEMPO
(ffmpeg atempo) so the film lands inside 2:00-2:30: writes public/audio/tempo/<id>.mp3
and scales every word time by 1/TEMPO. Caption text maps spoken spellings back to
on-screen tokens (F-D-A -> FDA, Z eleven forty-eight -> Z-1148-2025, ...).
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUD = ROOT / "public" / "audio"
TEMPO_DIR = AUD / "tempo"
CFG = ROOT / "narration.json"
OUT_PATH = ROOT / "src" / "timeline.json"
SRT = ROOT / "out" / "RecallRouter_v3.srt"
FPS = 30
TEMPO = 1.06
LEAD_SEC = 0.25
TAIL_SEC = 0.35
EXTRA_TAIL = {"s1": 0.25, "s4": 0.3, "s6": 2.0, "s7": 0.3, "s8": 1.2}
MAX_CAPTION_CHARS = 64

_PUNCT = ",.;:?!—"
_SPANS: dict[tuple[str, ...], str] = {
    ("open", "f-d-a"): "openFDA",
    ("f-d-a",): "FDA",
    ("class", "one"): "Class I",
    ("u-d-i", "d-i"): "UDI-DI",
    ("a-i",): "AI",
    ("two", "hundred", "and", "sixteen"): "216",
    ("two", "hundred"): "200",
    ("five-hundred-device",): "500-device",
    ("p-one",): "P1",
    ("z", "eleven", "forty-eight"): "Z-1148-2025",
    ("asset", "thirty-five"): "AST-00035",
    ("i-c-u", "b"): "ICU-B",
    ("kan", "one"): "KAN-1",
    ("thirteen", "of", "fifteen"): "13 of 15",
}
_SPANS_BY_LENGTH = sorted(_SPANS.items(), key=lambda kv: len(kv[0]), reverse=True)


def _key(word: str) -> str:
    return word.rstrip(_PUNCT).lower()


def normalize(words: list[dict]) -> list[dict]:
    keys = [_key(w["w"]) for w in words]
    out, i = [], 0
    while i < len(words):
        for span, repl in _SPANS_BY_LENGTH:
            n = len(span)
            if tuple(keys[i:i + n]) == span:
                last = words[i + n - 1]["w"]
                trailing = last[len(last.rstrip(_PUNCT)):]
                out.append({**words[i], "w": repl + trailing, "end": words[i + n - 1]["end"]})
                i += n
                break
        else:
            out.append(words[i])
            i += 1
    return out


def caption_chunks(words: list[dict], max_chars: int = MAX_CAPTION_CHARS) -> list[dict]:
    sentences, cur = [], []
    for w in words:
        cur.append(w)
        if w["w"][-1] in ".?!":
            sentences.append(cur)
            cur = []
    if cur:
        sentences.append(cur)

    def text(ws: list[dict]) -> str:
        return " ".join(x["w"] for x in ws)

    def split(ws: list[dict]) -> list[list[dict]]:
        total = len(text(ws))
        if total <= max_chars or len(ws) < 2:
            return [ws]
        best, best_score = 1, 1e9
        for k in range(1, len(ws)):
            left = len(text(ws[:k]))
            score = abs(left - total / 2) - (16 if ws[k - 1]["w"][-1] in ",;:" else 0)
            if score < best_score:
                best, best_score = k, score
        return split(ws[:best]) + split(ws[best:])

    return [{"text": text(c), "start": c[0]["start"], "end": c[-1]["end"], "words": c} for s in sentences for c in split(s)]


def ts(t: float) -> str:
    ms = int(round(max(0.0, t) * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt(scenes: list[dict]) -> int:
    SRT.parent.mkdir(parents=True, exist_ok=True)
    lines, n = [], 0
    for s in scenes:
        base = s["from"] / FPS
        caps = s["captions"]
        for i, c in enumerate(caps):
            nxt = caps[i + 1]["start"] if i + 1 < len(caps) else c["end"] + 0.5
            t0, t1 = base + c["start"], base + min(nxt, c["end"] + 0.5) - 0.02
            n += 1
            lines.append(f"{n}\n{ts(t0)} --> {ts(max(t1, t0 + 0.25))}\n{c['text']}\n")
    SRT.write_text("\n".join(lines), encoding="utf-8")
    return n


def tempo_copy(sid: str) -> float:
    TEMPO_DIR.mkdir(parents=True, exist_ok=True)
    src, dst = AUD / f"{sid}.mp3", TEMPO_DIR / f"{sid}.mp3"
    if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", f"atempo={TEMPO}",
                        "-c:a", "libmp3lame", "-b:a", "192k", str(dst)], check=True)
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(dst)],
                                capture_output=True, text=True, check=True).stdout.strip())


def main() -> None:
    cfg = json.loads(CFG.read_text())
    cursor, out = 0, []
    for s in cfg["scenes"]:
        sid = s["id"]
        al = json.loads((AUD / f"{sid}.json").read_text())
        dur = tempo_copy(sid)
        sc = lambda x: round(x / TEMPO + LEAD_SEC, 3)  # noqa: E731
        raw = [{"w": w["w"], "start": sc(w["start"]), "end": sc(w["end"])} for w in al["words"]]
        words = normalize(raw)
        frames = max(90, int(round((LEAD_SEC + dur + TAIL_SEC + EXTRA_TAIL.get(sid, 0.0)) * FPS)))
        out.append({
            "id": sid, "chip": s["chip"], "title": s["title"], "from": cursor, "frames": frames,
            "voiceAt": LEAD_SEC, "audio": f"audio/tempo/{sid}.mp3", "audioSec": round(dur, 3),
            "pauses": [{"start": sc(p["start"]), "end": sc(p["end"])} for p in al.get("pauses", [])],
            "words": words, "rawWords": raw, "captions": caption_chunks(words),
        })
        cursor += frames
    payload = {"fps": FPS, "width": 1920, "height": 1080, "tempo": TEMPO, "totalFrames": cursor,
               "totalSeconds": round(cursor / FPS, 2), "scenes": out}
    OUT_PATH.write_text(json.dumps(payload, indent=1) + "\n")
    n = write_srt(out)
    print(f"timeline: {len(out)} scenes, {cursor} frames = {cursor / FPS:.2f} s, {n} SRT cues")
    for x in out:
        print(f"  {x['id']:<3} {x['from']/FPS:6.2f} -> {(x['from']+x['frames'])/FPS:6.2f}  "
              f"dur {x['frames']/FPS:5.2f}s  vo {x['audioSec']:5.2f}s  {x['chip']} / {x['title']}")


if __name__ == "__main__":
    main()
