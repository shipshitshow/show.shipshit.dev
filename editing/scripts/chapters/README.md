# Chapter runner

`run_chapters.py` cuts a recap one chapter at a time, so the owner can review and fix a chapter on its own (Gate 2b in the vault page `brand/editing.md`), and joins the approved chapters into the full recap. It replaces the per-episode plan script for the simple case. Contract and code only: no media, no absolute paths. Run it on the Mac Studio.

```bash
python3 editing/scripts/chapters/run_chapters.py plan    <episode>             # validate, print durations and status
python3 editing/scripts/chapters/run_chapters.py chapter <episode> 2           # render chapter 2 (only if its inputs changed)
python3 editing/scripts/chapters/run_chapters.py all     <episode>             # render every changed chapter
python3 editing/scripts/chapters/run_chapters.py stitch  <episode> [--draft]   # join chapters + outro
```

`<episode>` is the episode folder or its id (`<YYMMDD>`, resolved by `workspace.py`). `--height 720` (default, review copy) or `--height 1080`. `--force` re-renders even when nothing changed. `plan --vault <path to brand/editing.md>` warns if the vault page no longer contains the rule numbers copied into `RULES` at the top of the script.

## Input: `<episode>/chapters.json`

Next to `episode.json`:

```json
{
  "schema_version": 1,
  "source": "raw/261111.mp4",
  "outro": { "ss": 2494.5, "dur": 12 },
  "caption_fixes": { "vibe edit": "vibe-edit" },
  "chapters": [
    { "id": "intro", "title": "Intro", "start": "0:32", "end": "1:12", "notes": "" },
    { "id": "vibe-editing", "title": "Vibe editing", "start": "1:12", "end": "1:52", "drop": [["1:30", "1:34"]], "denoise": false, "approved": false }
  ]
}
```

- Times are **source** seconds or `MM:SS` / `H:MM:SS`. `source` defaults to `raw/<episode id>.mp4`.
- `drop` removes a span from inside the chapter (a cut); `outro` is the goodbye in the source (`ss`, `dur`, optional `src`).
- `approved` flips to `true` after the owner approves the chapter. `stitch` refuses anything unapproved unless `--draft`.
- `title`, `notes` and `approved` are not part of the cache key; editing them never triggers a re-render.

## Output

In `<episode>/out/chapters/`: `NN-<id>-<h>p.mp4` per chapter, a `.srt` beside it, and `.work/` (intermediates, loudness and hash record). `stitch` writes `<episode>/out/recap[-draft]-<h>p.mp4` plus `.srt`, and a report in `.work/`. Every render still goes to the thread as a playable copy under 90 MB; the script warns above that.

A chapter is re-rendered only when its inputs change: the source file, its segments, the denoise flag, the music file, the chapter's start position in the recap (the music bed offset), the rule values and the script version. Changing one chapter's length shifts the later chapters' music offset, so those redo audio and captions (seconds) but not video.

## What each chapter gets (rules from `brand/editing.md`)

- Plate: the raw frame as is, 60 fps, 720p/1080p, SAR 1:1, bt709 tv range.
- Dialog: 15 ms fades at every cut, high-pass 80 Hz, optional `afftdn` (`"denoise": true`).
- Voice chain on the clean dialog (added 14 Nov 2026; tool defaults, not an owner decision): the level is measured and brought to -19 LUFS, then `acompressor` (ratio 3, threshold 3 dB above that level, attack 10 ms, release 150 ms, knee 4, no makeup gain), then `deesser` at intensity 0.5. The level step comes first because the de-esser and the compressor threshold depend on the absolute level, so the chain acts the same on every recording. These are tool defaults, not edit rules. Checked by meter on three stretches of the 11 Nov 2026 livestream at the master level, not auditioned: loudness range from about 6 to about 4.7 LU, loudest sibilant frame 2 to 6 dB lower. The de-esser is deliberately mild; listen before raising it. The music bed level follows the processed dialog.
- Music: "On The Flip", seamlessly looped, ducked under speech, about 28 dB under the voices, 0.5 s fade-in on the first chapter only; the bed is positioned by the chapter's place in the recap so it is continuous across chapters.
- Master: two-pass `loudnorm` to -14.5 LUFS, true peak limited to -1.5 dBTP. Measured values are written to the meta file and flagged when off.
- Captions: whisper `small.en` on the clean dialog, ASR name fixes (Claude, Claude Code, Grok, PHP, Cloudflare, Ship Sh\*t Show, plus `caption_fixes`); every applied fix is in the meta file.

`stitch` joins the chapter clips and the outro (built with `_assets/outro/src/build_outro.py`) with one filter graph. At each chapter boundary it overlays the pixel break from `../transitions/pixel.py` (`cut --style chunks --dur 0.36 --direction right --segment-only`, the shared template's only transition, see `../template.py`): an opaque 0.36 s segment centred on the boundary that replaces the frames around it. It is cached in the work folder by its two clips. No sound effect: the audio joins with the chapters' own 15 ms fades. The outro joins with a hard cut. The output gets a -1.5 dBTP limiter.

## Motion layer (optional, per chapter)

A chapter may carry a `motion` list. A chapter without one renders exactly as before (same filter graph, same cache key). `plan` prints the motion timeline and validates it without rendering: overlaps, times outside the chapter or inside a dropped span, missing asset files, overlays that land on a face, the safe margin, the asterisk box or the lower-third band. Errors stop `chapter`/`all`; warnings do not.

```json
{
  "words": "out/video/outputs/work/words_all.json",
  "layouts": {
    "wide": { "faces": [[150, 20, 370, 640], [1260, 100, 380, 560]] },
    "closeup": { "crop": [0, 0, 1280, 720], "owner_approved": true, "faces": [[0, 0, 1920, 1080]] }
  },
  "chapters": [{ "id": "vibe-editing", "start": "1:12", "end": "1:52", "motion": [
    { "type": "broll",  "mode": "overlay", "asset": "assets/eighty-twenty.mp4", "at": "1:20", "dur": 2.5, "box": [720, 240, 480, 270] },
    { "type": "broll",  "mode": "cutaway", "asset": "assets/screen.mp4", "at": "1:30", "dur": 4, "from": 12 },
    { "type": "mascot", "asset": "assets/claude.png", "at": "1:14", "dur": 4, "corner": "bl", "width": 230 },
    { "type": "layout", "layout": "closeup", "at": "1:36", "dur": 5 },
    { "type": "pop",    "keyword": "five videos", "near": "1:44", "text": "5 VIDEOS", "color": "red" }
  ] }]
}
```

- Times are **source** seconds or `MM:SS`, the same clock as `start`, `end` and `drop`. Windows are `at` + `dur` (or `end`). A time inside a dropped span or outside the chapter is an error. Asset paths are relative to the episode folder.
- `broll`: `mode` is `cutaway` (full frame) or `overlay` (needs `box` `[x, y, w, h]` in 1920x1080 pixels); `asset` is a video or an image; `from` seeks into a video. The hosts' audio, J/L edits included, keeps playing underneath.
- `mascot`: `asset` (sprite or alpha video), `corner` `tl|tr|bl|br`, `width`, `margin`, `enter`/`exit` seconds. It slides in and out along an x expression: a hard slide, no alpha fade.
- `layout`: `layout` names an entry of `layouts` in `chapters.json` (nothing is built in, the crops belong to the recording). `{"crop": [x, y, w, h]}` is a 16:9 closeup; `{"two_up": [[x, y, w, h], [x, y, w, h]]}` joins two 8:9 crops. `faces` are `[x, y, w, h]` rects in the output frame; overlays are checked against them. A scaled-up crop is a zoom on people, so it needs `"owner_approved": true` or `plan` refuses it; two-up crops of full half-frames (960 wide) need no approval.
- `pop`: `keyword` (timed from the word timings in `words`, `near` picks the occurrence) or `at`/`dur`; `text`, `color` `white|red`, `size`, `center`. It scales from 70% to 100% over 0.18 s with an ease-out and cuts away hard. It is drawn with Pillow: run the runner with a Python that has it installed (the other kinds need only ffmpeg).
- Layer order is plate, then motion, then the hosts' layer on top. Each overlay is gated with `enable` and `eof_action=pass`, so nothing is held after its window.

Brand rules the validator enforces (from the vault pages `brand/editing.md` and `brand/placement.md`):

- Hosts first: hosts on screen at least 80% of the runtime (a cutaway share over 20% warns).
- Calm cutting: no window under 0.5 s, and layout windows closer than 2 s are merged or flagged.
- Hard cuts only: no fades, dissolves or alpha fades, and no zoompan, xfade or blend in the generated graph (unit-tested).
- No text cards: a pop is a few words over the hosts, never a full-frame card.
- No zoom on people: zoom on screen content only; a host closeup needs the owner's approval.
- Visible zones only (above the heads, on the centre seam, or at the edges), brand colours only (charcoal, white, red #E83B3B), the mascot kept off faces, a 5% safe margin, clear of the asterisk box (x 1680 to 1824, y 96 to 240).

The motion list, its assets and the layouts enter the video cache key only when present, so adding or editing motion re-renders that chapter's video and nothing else. Unit tests (`test_motion.py`, standard library only) run in CI.

## Not in v1 (use the per-episode scripts for these)

- A host matte under the motion layer (the host matte in `../matte/` is only needed with background overlays): overlays sit on top of the plate and are kept off the faces by the `faces` rects, not by a matte, so they cannot go behind a host.
- Beat or silence aware placement of motion (windows are given by hand or by a spoken keyword), and the 80% hosts-share check counts cutaways only.
- J/L split edits (motion never touches audio, so it does not conflict with them), and the music lift under the goodbye and end screen.
- An independent caption-sync check (captions come from the clip's own audio, and the joined SRT is shifted by clip length, not re-transcribed). A product name split across two cues is not fixed.
- Whisper output here has no punctuation or capitalisation beyond the name fixes.
- Per-chapter masters are not re-normalised across the stitch (the joined recap reads about 0.5 LU under the chapter target).
- The duck settings are starting values carried from 261111, not confirmed. The music bed (ducked, about 28 dB under the voices, 0.5 s fade-in) and the -14.5 LUFS chapter target still differ from the shared template in `../template.py` (flat bed at -40 dB, 0.4 s fade-in, -14 LUFS); that is a separate change.
- Nobody has listened to any output, and the motion animation (slide, pop scale) has been checked on still frames only, not for smoothness.
