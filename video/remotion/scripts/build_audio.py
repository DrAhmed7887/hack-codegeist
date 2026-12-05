#!/usr/bin/env python3
"""Build narration_master.wav + src/timeline.json (frame-accurate shots, caption cues).

Adapted from hack-whitecircle-halo/video/scripts/build_audio_master.py.
Order: beat, beat, [title card], beat ... Title cards are silent VO gaps.
Each beat is time-stretched by TEMPO (pitch-preserving atempo <= 1.08), trimmed
to its last spoken word + a short tail, padded, and concatenated. Word times are
scaled by TEMPO and mapped to global frames; SHOTS durations derive from this.
"""
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from beats import BEATS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
NAR = ROOT / "public" / "audio" / "narration"
TMP = ROOT / "out" / "audio_tmp"
TMP.mkdir(parents=True, exist_ok=True)
FPS = 30
TEMPO = 1.06
SR = 48000

# film order: ("beat", id, pad_before_s, pad_after_s) or ("card", id, frames)
ORDER = [
    ("beat", "b01_cold", 0.30, 0.45),
    ("beat", "b02_name", 0.10, 0.55),
    ("card", "card1", 58),
    ("beat", "b03_refusal", 0.25, 0.70),
    ("card", "card2", 58),
    ("beat", "b04_rovo", 0.25, 0.65),
    ("card", "card3", 58),
    ("beat", "b05_extract", 0.25, 0.55),
    ("beat", "b06_approve", 0.25, 0.70),
    ("card", "card4", 58),
    ("beat", "b07_proof", 0.30, 0.70),
    ("beat", "b08_limit", 0.25, 0.70),
    ("beat", "b09_close", 0.25, 2.60),
]


def run(cmd):
    subprocess.run(cmd, check=True, capture_output=True)


def main():
    beats = {b["id"]: b for b in BEATS}
    parts, shots, captions = [], {}, []
    frame = 0
    for item in ORDER:
        if item[0] == "card":
            _, cid, nfr = item
            wav = TMP / f"{cid}_silence.wav"
            run(["ffmpeg", "-y", "-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=stereo", "-t", f"{nfr / FPS:.6f}", "-c:a", "pcm_s16le", str(wav)])
            parts.append(wav)
            shots[cid] = {"from": frame, "duration": nfr}
            frame += nfr
            continue
        _, bid, pre, post = item
        meta = json.loads((NAR / f"{bid}.json").read_text())
        words = meta["words"]
        last_end = words[-1]["e"] / TEMPO
        speech = last_end + 0.12
        total_s = pre + speech + post
        nfr = round(total_s * FPS)
        dur = nfr / FPS
        wav = TMP / f"{bid}.wav"
        ms = int(round(pre * 1000))
        run(["ffmpeg", "-y", "-i", str(NAR / f"{bid}.mp3"), "-af",
             f"aresample={SR},atempo={TEMPO},atrim=end={speech:.6f},asetpts=PTS-STARTPTS,"
             f"afade=t=out:st={max(0, speech - 0.06):.6f}:d=0.06,adelay={ms}|{ms},apad",
             "-t", f"{dur:.6f}", "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", str(wav)])
        parts.append(wav)
        # segments -> caption cues (word indices from whitespace split of each tts segment)
        segs, wi = [], 0
        for s in beats[bid]["segments"]:
            n = len(s["tts"].split())
            ws = words[wi:wi + n]
            assert len(ws) == n, (bid, s["tts"])
            st = frame + round((pre + ws[0]["s"] / TEMPO) * FPS)
            en = frame + round((pre + ws[-1]["e"] / TEMPO) * FPS)
            segs.append({"cap": s["cap"], "start": st, "end": en,
                         "words": [{"w": w["w"], "f": frame + round((pre + w["s"] / TEMPO) * FPS)} for w in ws]})
            wi += n
        assert wi == len(words), (bid, wi, len(words))
        shots[bid] = {"from": frame, "duration": nfr, "segments": segs}
        frame += nfr
    concat = TMP / "concat.txt"
    concat.write_text("".join(f"file '{p.resolve()}'\n" for p in parts))
    master = NAR / "narration_master.wav"
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat), "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(master)])
    # lossless FLAC copy is what the composition reads (identical PCM, 1/6 the size in git)
    run(["ffmpeg", "-y", "-i", str(master), "-c:a", "flac", "-compression_level", "12", str(NAR / "narration_master.flac")])
    # caption windows: segment start -> next segment start (or segment end + 12f), capped
    for bid, sh in shots.items():
        segs = sh.get("segments")
        if not segs:
            continue
        for i, s in enumerate(segs):
            nxt = segs[i + 1]["start"] if i + 1 < len(segs) else min(s["end"] + 14, sh["from"] + sh["duration"])
            captions.append({"from": s["start"], "duration": max(12, nxt - s["start"]), "text": s["cap"], "shot": bid})
    tl = {"fps": FPS, "tempo": TEMPO, "total": frame, "shots": shots, "captions": captions}
    (ROOT / "src" / "timeline.json").write_text(json.dumps(tl, indent=1) + "\n")
    print(f"total {frame} frames = {frame / FPS:.2f}s")
    for k, v in shots.items():
        print(f"  {k:12s} {v['from']:5d} +{v['duration']:4d}  ({v['from'] / FPS:6.2f}s)")


if __name__ == "__main__":
    main()
