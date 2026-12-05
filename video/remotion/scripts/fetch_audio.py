#!/usr/bin/env python3
"""Download the Mixkit music bed and SFX the film uses into public/audio/.

The Mixkit licences allow using these files inside the rendered video, but the
Mixkit User Terms do not allow redistributing the raw files, so they are not
committed (see .gitignore). Run this once before `remotion render` or studio.
Each file is checked against the sha256 of the copy the film was rendered with;
a mismatch aborts and nothing is kept. Sources and licences: public/audio/ATTRIBUTION.md.
"""
import hashlib
import sys
import urllib.request
from pathlib import Path

AUDIO = Path(__file__).resolve().parent.parent / "public" / "audio"

FILES = [
    ("bgm-cat-walk.mp3", "https://assets.mixkit.co/music/371/371.mp3",
     "e241cba000ce12e52cadd4c9956274e391ef1f66d1e48a5dd40bfc21645aa489"),
    ("sfx/click-camera.mp3", "https://assets.mixkit.co/active_storage/sfx/1133/1133-preview.mp3",
     "042d01db7a4a0c492c580c0d3d64460c0ceb8638f0c6419d0e4b7a9ba2ac8eed"),
    ("sfx/transition-soft.mp3", "https://assets.mixkit.co/active_storage/sfx/2608/2608-preview.mp3",
     "0e25921648c66e30924892ee17110ae621243de770b2944496526845a15a9998"),
    ("sfx/swoosh-quick.mp3", "https://assets.mixkit.co/active_storage/sfx/166/166-preview.mp3",
     "5d8153579cfbd4ec23738494dff8dec95b3737981578222b793eff9e3fdd4ca8"),
    ("sfx/whoosh-fast.mp3", "https://assets.mixkit.co/active_storage/sfx/1490/1490-preview.mp3",
     "b88fd5d484251930efd6eca78c4340339908ea29d1e69bd24fb5191a10da4f78"),
    ("sfx/impact-cine.mp3", "https://assets.mixkit.co/active_storage/sfx/1143/1143-preview.mp3",
     "9854bff8a78fcebef95350ff0ec72a41ba449ab372bbd601b55d84de13bd626d"),
]


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> None:
    for rel, url, want in FILES:
        dest = AUDIO / rel
        if dest.exists() and sha256(dest.read_bytes()) == want:
            print(f"[cached] {rel}")
            continue
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read()
        got = sha256(data)
        if got != want:
            sys.exit(f"ABORT: {rel} sha256 {got} != expected {want} (source changed; re-check the licence and re-master)")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        print(f"[ok] {rel} {len(data)} B")


if __name__ == "__main__":
    main()
