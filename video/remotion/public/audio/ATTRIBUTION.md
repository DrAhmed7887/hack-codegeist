# Audio attribution

Every audio file used by the RecallRouter demo film. No other audio is rendered.

| File | What | Source | Licence |
|---|---|---|---|
| `narration/b01_cold.mp3` ... `narration/b09_close.mp3`, `narration/narration_master.flac` (the file `src/Main.tsx` plays; `scripts/build_audio.py` also writes an identical-PCM `narration_master.wav`, which is gitignored) | Voice-over | ElevenLabs text-to-speech, voice "Eric - Smooth, Trustworthy" (`cjVigY5qzO86Huf0OWal`), model `eleven_multilingual_v2`, generated 2026-12-05 by `scripts/gen_voice.py` (b01 and b04 re-voiced the same day after a wording fix) on the author's paid Creator plan | ElevenLabs paid-plan output, commercial use permitted under the ElevenLabs Terms of Service for paid subscribers |
| `narration/b0*.json` | Word timings only (no audio, no API response metadata, no keys) | derived from the ElevenLabs `with-timestamps` response | n/a |
| `bgm-cat-walk.mp3` | Music bed, about 21 LU under the voice | Mixkit, "Cat Walk" by Arulo, https://assets.mixkit.co/music/371/371.mp3 (copied from video-shotcraft `assets/audio/bgm/cat-walk.mp3`) | Mixkit Stock Music Free License (https://mixkit.co/license/#musicFree) |
| `sfx/click-camera.mp3` | Button clicks | Mixkit "Camera shutter click", https://assets.mixkit.co/active_storage/sfx/1133/1133-preview.mp3 | Mixkit Sound Effects Free License (https://mixkit.co/license/#sfxFree) |
| `sfx/transition-soft.mp3` | Camera moves 2 and 3 | Mixkit "Air zoom vacuum", https://assets.mixkit.co/active_storage/sfx/2608/2608-preview.mp3 | Mixkit Sound Effects Free License |
| `sfx/swoosh-quick.mp3` | Title cards | Mixkit "Fast small sweep transition", https://assets.mixkit.co/active_storage/sfx/166/166-preview.mp3 | Mixkit Sound Effects Free License |
| `sfx/whoosh-fast.mp3` | Camera move 1 | Mixkit "Fast whoosh transition", https://assets.mixkit.co/active_storage/sfx/1490/1490-preview.mp3 | Mixkit Sound Effects Free License |
| `sfx/impact-cine.mp3` | End-card wordmark | Mixkit "Cinematic whoosh deep impact", https://assets.mixkit.co/active_storage/sfx/1143/1143-preview.mp3 | Mixkit Sound Effects Free License |

The SFX files are byte copies of the Mixkit-verified entries in
`hack-whitecircle-halo/video-remotion/public/audio/ATTRIBUTION.md`. The
template files with unverified provenance (keyboard, riser-cine, sparkle,
whoosh-big, pop) and the unverified `bgm-tech-house` track are not used.
These audio files are not covered by the repository's code licence.

The Mixkit files (`bgm-cat-walk.mp3`, `sfx/*.mp3`) are **not committed**: the Mixkit
licences cover their use inside the rendered film, and the Mixkit User Terms do not
allow making the raw files available to third parties. Run
`python3 scripts/fetch_audio.py` before rendering; it downloads each file from the
URL above and aborts unless the sha256 matches the copy the film was rendered with.
