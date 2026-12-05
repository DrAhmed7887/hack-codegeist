#!/usr/bin/env bash
# Two-pass EBU R128 loudness mastering (I=-16, TP=-1.5, LRA=11, linear), video stream copied.
# Usage: scripts/master.sh <raw.mp4> <out.mp4>
set -euo pipefail
IN="$1"; OUT="$2"
M=$(ffmpeg -hide_banner -i "$IN" -vn -af loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { printf '%s' "$M" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -hide_banner -loglevel error -y -i "$IN" -c:v copy \
  -af "loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true,aresample=48000" \
  -c:a aac -b:a 192k -ar 48000 -ac 2 -movflags +faststart "$OUT"
echo "pass1: I=$(get input_i) TP=$(get input_tp) LRA=$(get input_lra) offset=$(get target_offset)"
