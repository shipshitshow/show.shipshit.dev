# Editing scripts: what is tracked, what exists elsewhere

Only a small part of the edit pipeline lives in this repository (the repo is public; media and project files stay in `~/content`, see `../README.md`).

## Tracked here

| Path | What it is |
|---|---|
| `edit.py` | unified show editing CLI (`bun run edit`): `init`, `motion` (validate/check/render), `short` (full 9:16 pipeline + 720p review + check), `recap` (chapters, behind-host motion, dual render), and `check` (unit tests run in CI) |
| `check.py` | unified automated quality gate: vault template rules, motion spec & live Playwright DOM audit (safe zones, WCAG AA contrast, mobile type floor), caption rules, Apple Vision matte overlap (`<=15%`), ffprobe/loudness/decode, and `cutaudit` |
| `motion_kit/` | zero-framework SVG kinetic motion engine (`kit.html`, `kit.js`, multi-worker `render_motion.mjs`, Playwright DOM `check_motion.mjs`, `validate_motion.py`) supporting 16:9 transparent ProRes 4444/WebM overlays and 9:16 snappy charcoal-grid cutaways & cards |
| `workspace.py` | resolves the content/labs roots; runs from any checkout |
| `shorts/` | Shorts build scripts (own README) |
| `chapters/` | chapter-by-chapter runner: `plan`, `chapter`, `all`, `stitch` from an episode's `chapters.json`, with an optional per-chapter `motion` layer (b-roll, mascot, layouts, keyword pops; own README, unit tests run in CI) |
| `takes/` | transcript take-picker: `pick.py` ranks self-contained 20 to 90 s candidate Shorts from an episode transcript and emits `short.json` `segs` (own README, unit tests run in CI) |
| `trim/` | dead-air and filler trimming: `trim.py` reads word timings plus the source media and writes a cut list (EDL) and an audit report, optionally rendering the trimmed media (own README, unit tests run in CI) |
| `cutaudit/` | cut audit: `audit.py` checks every cut of an EDL, `chapters.json` or Short `short.json` against the waveform and the word timings (mid-word, clipped edges, double pause, doubled phrase), writes `cut-audit.json`, a PASS/WARN/FAIL report, waveform PNGs and an unapplied nudged EDL (own README, unit tests run in CI) |
| `revisions/` | `revlog.py`: append-only per-episode revisions log (input hashes, tool versions, output sha256/duration/loudness, EDL summary) with `add`/`show`/`diff`, plus `credits` for b-roll attribution (`UNVERIFIED` when metadata is missing); own README, unit tests run in CI |
| `privacy/` | privacy and on-screen text sweep: `sweep.py` samples frames, OCRs them (Apple Vision, tesseract fallback) and flags keys, tokens, `.env` lines, emails, phones, IBAN/cards, URL secrets, home paths and denylisted names; writes a redacted JSON and markdown report plus merged review ranges, optionally a blur filter that is never applied for you (own README, unit tests run in CI) |
| `matte/` | host matte: Apple Vision person segmentation (`vmatte.swift`) plus `matte_post.py` (own README) |
| `grade/` | automatic colour correction: `grade.py` measures each recording's own footage and corrects the host cameras before the recap and Shorts are cut (own README) |
| `package/` | release-package check: `check.py` validates the title (about 45 characters, Title Case), the tweet (link in the first reply, hashtags), five Shorts, three thumbnails and the caption safe zones, and writes a PASS/WARN/FAIL report citing the vault rule for each; says where no rule exists; `safezone.py` is the zone shared with `render/` (own README, unit tests run in CI) |
| `render/` | dual render: `dual.py` turns one finished master into a clean YouTube copy (stream copy) and a burned-caption X/LinkedIn copy at full quality, with one shared audio encode at about -14 LUFS under a limiter and Shorts-style captions inside the package-check safe zone; `--dry-run` prints the ffmpeg commands (own README, unit tests run in CI) |
| `transitions/` | pixel transitions: `pixel.py` renders the opening (branded wallpaper frame that breaks into pixel chunks onto the footage) and the cut-to-cut chunk transition in code, 16:9 and 9:16, no sound effect and no text; `wall.py` draws the wallpaper and the chunk mask (own README, unit tests run in CI; needs numpy and Pillow) |

## What exists for the 261111 episode (not tracked)

The 261111 episode was built by one-off scripts in its work folder, `~/content/brands/shipshitshow/projects/2026-11-11_261111/out/video/outputs/work/`. They are not copied here: nearly all hard-code that episode's absolute paths (raw file, project folder, a per-session scratch folder for chunks, matte and test renders) and its editorial decisions. Treat the folder as the record of how 261111 was made. Everything below was read on 2026-11-13; "episode-agnostic" means the logic would work on another episode once its paths and inputs are parameterised, not that it already does.

Pipeline order: ASR, cuts, plan, audio, captions, render, EDL. Versions v1 to v4 are earlier iterations; `*_final` and `*_v4` are the last ones.

| Script(s) | Verdict | Why |
|---|---|---|
| `matte_post.py` | **agnostic** (now tracked in `matte/`) | takes input and layout as arguments; only the lower-third boxes are 261111's |
| `build_audio_v4.py` (earlier `build_audio*.py`) | **nearly agnostic** | the mastering chain is generic: highpass 80 Hz, light `afftdn`, fixed gain to -14 LUFS, limiter at -1 dBTP, end fade, noise-floor check; but the project path, scratch path and the stinger whoosh count (4) are hard-coded and it reads `stage_audio_v4` |
| `build_final.py` (renderer) | **nearly agnostic** | generic shot renderer: plate, b-roll/mascot overlays, matted hosts, foreground overlays, from a plan JSON; hard-codes the scratch and `vmatte` binary paths, 30 fps, the X-layout crop, and imports the raw path and encoder spec from `build_v1.py` |
| `build_edl_final.py` | **nearly agnostic** | writes EDL csv/json from the plan JSON; project path and the chapter names list are 261111's |
| `asr_chunks.py` | **nearly agnostic** | 24 s whisper-cli chunker; total duration (508.2 s) hard-coded |
| `asr_v3.py`, `env_v3.py` | **helpers** | verbatim-leaning whisper text and RMS envelope for a source span; the raw path is hard-coded, the functions take times |
| `build_srt_final.py` | **episode-specific** | builds captions from this episode's word list, plan JSONs and ASR name fixes |
| `plan_final.py` (earlier `plan_v1` to `plan_v4`) | **episode-specific** | the edit itself as code: x-layout ranges, inserts, b-roll and mascot timings, end-screen source time, six chapters; the structure (pieces to plan JSON) is reusable, the content is not |
| `cuts_v1.py` to `cuts_v4.py`, `stage_audio*.py` | **episode-specific** | the cut list (source timestamps and the reasons) and the audio assembly that follows it |
| `build_v1.py` to `build_v4.py` | **superseded** | earlier renderers; `build_final.py` replaced them |
| `mascot_pos*.py`, `mascot_sheet.py`, `review_page.py` | **episode-specific** | review and placement helpers for this episode's overlays |
| `gen_subscribe.py`, `lift_subscribe*.py` | **one-off assets** | a placeholder subscribe pill, and a pill lifted from a previous recap video; the lifted pill sits in the project assets and is reused as is |

**Chapter split:** there is no standalone chapter-split script. Chapters are segment boundaries in the plan (`seg_starts` in `plan_final.py`), the chapter names are a list in `build_edl_final.py`, and the stingers/whoosh at each chapter start come from the same plan. Cutting an episode into individually edited chapters is now covered by `chapters/` for cuts plus the declarative motion layer (no host matte); the 261111 edit itself was one timeline with chapter markers.

## If you rebuild this for another episode

1. Start from `matte/` (already generic) and the generic parts of `build_final.py`, `build_audio_v4.py`, `build_edl_final.py`.
2. Replace the hard-coded paths with `workspace.py` roots (`SHIPSHITSHOW_CONTENT_ROOT`); do not commit absolute home paths or media.
3. Write the plan (cuts, layout ranges, overlays) as data for the new episode rather than editing `plan_final.py`.
