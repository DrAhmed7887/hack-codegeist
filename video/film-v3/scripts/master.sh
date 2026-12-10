#!/usr/bin/env bash
# Two-pass loudnorm to -16 LUFS / -1.5 dBTP (voice + synthesized SFX only, no music),
# then blackdetect + silence QA gates. Usage: scripts/master.sh out/raw.mp4 out/RecallRouter_v3.mp4
set -euo pipefail
RAW="$1"; FINAL="${2:-out/RecallRouter_v3.mp4}"
read -r I TP LRA TH OFF < <(ffmpeg -hide_banner -i "$RAW" -af loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json -f null - 2>&1 \
  | python3 -c "import sys,json; t=sys.stdin.read(); i=t.rindex('{'); d=json.loads(t[i:t.index('}', i)+1]); print(d['input_i'],d['input_tp'],d['input_lra'],d['input_thresh'],d['target_offset'])")
ffmpeg -v error -y -i "$RAW" -af "loudnorm=I=-16:TP=-1.5:LRA=9:measured_I=$I:measured_TP=$TP:measured_LRA=$LRA:measured_thresh=$TH:offset=$OFF:linear=true,aresample=48000" \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k "$FINAL"
ffmpeg -hide_banner -i "$FINAL" -af ebur128 -f null - 2>&1 | grep -A1 Integrated | tail -1
B=$(ffmpeg -hide_banner -i "$FINAL" -vf "blackdetect=d=0.1:pix_th=0.10" -an -f null - 2>&1 | grep -c black_start || true)
echo "black segments: $B"
ffmpeg -hide_banner -i "$FINAL" -af silencedetect=n=-45dB:d=4 -vn -f null - 2>&1 | grep silence_duration && echo "FAIL: silence > 4 s" || echo "PASS: no silence > 4 s"
