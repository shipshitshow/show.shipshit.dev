# Channel thumbnail redo: handoff (paused 2026-11-05)

last_verified: 2026-11-05

Owner after this note: the "Thumbnails: Regenerate" thread. Nothing here is uploaded or live.

## Locked style (Vincent)
- Ultra-realistic photoreal, 4K photo look. Famous people (Sam Altman, Dario Amodei, Elon Musk) facing camera, model-release / flexing energy, large glowing OFFICIAL company logos behind them.
- NO text on thumbnails. Only the image plus the asterisk top right (white for videos, red #E83B3B for livestreams). Never depict Vincent or Mitchell.
- Generated likenesses are unverified: check faces before publishing.

## Feedback on the redo batch (sheetH)
- 0929 three-way (Sam, Dario, Elon) and 1020 Sam vs Dario: good.
- 1006: Elon is good; the butler robot is bad. Use the real Grok bot mascot (white glossy sphere, two black pill eyes; reference `raw/grokbot.png`) plus the official Grok logo. A redo was started with `~/gen11.sh` (`EP1006-raw.png`, previous kept as `EP1006-raw.previous.png`): review it.
- 1013: Dario must be in front with a low worm's-eye camera like the 0929 shot, Dario only, Anthropic logo behind. Redo started with `~/gen11.sh` (`EP1013-raw.png`, previous kept as `.previous.png`): review it.
- 1027 Genfeed: rocket and keynote both rejected. KEEP the current published thumbnail (retro split portrait with the glass G, "Genfeed.ai: Our Higgsfield Alternative You Can Self-Host", youtube.com/watch?v=kH3jy7CK1YU). Fetch from https://i.ytimg.com/vi/kH3jy7CK1YU/maxresdefault.jpg.

## Where things are (Mac Studio)
- Base: `editing/projects/261103/video/thumbnails/`, raw renders in `raw/<LABEL>-raw.png`.
- Compose: `./compose.sh <LABEL>` (run via `zsh -lc`) writes `thumb-<LABEL>.png` (1280x720) and `-1920x1080.png`, stamping the white asterisk (`shorts/_work/brand/asterisk-white-768.png`). A generate-then-stamp script (red for livestreams) is being added to the weekly-runbook PR.
- Generation: `~/gen9.sh`, `~/gen10.sh` (official logos), `~/gen11.sh` (1006/1013 redo) call `codex exec --skip-git-repo-check -C <dir> -` with the prompt on stdin; scripts need `#!/bin/zsh -l`. Reference images work by naming an absolute file path in the prompt.
- Official logo files (white PNGs in `raw/`): `openai-white.png`, `anthropic-white.png` (bold A-slash glyph), `grok-white.png`, `gf-white.png` (Genfeed emblem), `grokbot.png`. Sources: simple-icons via jsDelivr for anthropic/openai; Grok from unpkg `@lobehub/icons-static-svg/icons/grok.svg`.
- Still to do: finish 0929, 1006, 1013, 1020, then the rest of the channel in the same style.
