# Edit asset audit: animation, b-roll, transitions, SFX, music (proposal)

Status: proposal for next week, 3 Dec 2026. Nothing in the live 261201 edits, `template.py` or the vault rules was changed.
Goal: more automation, less editing time per week. Approved elements are not redesigned: the pixel opening (fine-tune only), the On The Flip bed, the asterisk and the caption style.

Direction from Vincent, 3 Dec 2026: he likes the current intro and expects to ship the 261201 video as it is. For the next episode the animation is not redone; outside assets are added so it looks more finished. Read the recommendations below that way: keep the intro and the existing animation, and bring in outside assets mainly for SFX (#1, #2), b-roll icons (#6) and the licensed music record (#5).

## How this was checked

Read, not watched or listened to: the 261201 Shorts and recap plans, per-Short `short.json` and `assets/manifest.json`, `template.py`, `transitions/` and `shorts/mix.py`/`solo.py`, the vault `brand/editing.md` and the shared asset folders (metadata and loudness only). No rendered frame or audio was opened, so "rough" below means "mismatch with the rules or the code", not "looks or sounds bad". Vincent's ears and eyes decide the rest.

## Ranked recommendations (impact against effort)

| # | Element | Verdict | Impact | Effort |
|---|---------|---------|--------|--------|
| 0 | Native 1080p export | Make resolution a single setting; 1080p is the final | High | Medium |
| 1 | Whoosh SFX | Improve | High | Low |
| 2 | Tick SFX | Improve (with #1) | Medium | Low |
| 3 | Red-slash stinger and chapter runner | Replace with the pixel break | High | Medium |
| 4 | Pixel break render cost | Keep design, add a cache | Medium | Low |
| 5 | Music level and licence record | Keep track, fix the record | Medium | Low |
| 6 | B-roll cards | Keep pipeline, add a licensed icon base | Medium | Medium |
| 7 | Short covers | Keep look, script the repeat steps | Medium | Medium |
| 8 | Motion engine | Keep Playwright; park HyperFrames | Low now | High |

### 0. Native 1080p export: one resolution setting, 1080p for every final

Vincent, 3 Dec 2026 (confirmed): review slices and chapter clips stay 720p so they are quick to check and play in the thread; every final export is always 1080p, and nothing 720p is ever uploaded. The vault `brand/editing.md` already says this in its output table ("1080p60 master plus a 720p review proxy") and in Gate 2b (one 720p clip per chapter), so the rule is consistent; the gap is that the scripts do not enforce it. Proposed one-line vault addition: "Finals are always 1920x1080; 720p is for review clips only and is never uploaded." (not applied, the vault is unchanged).
Verified in the content tree (script and file checks, nothing rendered or watched):
- The 261201 source `raw/261201.mp4` is 1920x1080 (plan.md). The only video files in `out/video/outputs/work` are four 1280x720 test clips (intro and act 1 and 2). The plan asks for "test clips first ... at 720p"; the `final/` folder is empty, so no final 261201 export exists yet and none is 720p.
- The older recap builders build both sizes: `assemble_v8.py` (261117) renders a 1920x1080 master and a 1280x720 proxy, and 261124 has `mk720.sh`/`mk720_v2.sh` that make 720p review files. So 720p is a review-proxy habit, not a bug in the final, but the sizes are typed into each script by hand.
- 18 `.py`/`.sh` files in the content tree contain 1280 or 896 (grep over all projects; some are thumbnail or intro builders, not all recap builders). The tracked `editing/scripts` contain no hard-coded 1280x720 outside `template.py`, which already carries both 1920x1080 and 1280x720 values for the asterisk box.
- The plan states the host tile is 896x504 in the stream layout, so a full-frame close-up is about 2.14x upscaled and will look soft even in a 1080p container. A 1080p export does not fix source softness; only a higher-resolution source would.
Recommendation: move the output size to one constant in `template.py` (1920x1080 final, 1280x720 only as an explicit `--proxy` review flag), derive every overlay position from it, and have the recap build refuse to name a 720p file "final". Add a probe check at the end of the build that fails when the final is not 1920x1080.
Not verified: the exact count of recap scripts that need the change (the "about a dozen" figure came from the coordinator and I could only confirm 18 files with the numbers, mixed with other uses), and whether any upload so far was 720p (check the YouTube video resolutions with the API before saying so).

### 1. Whoosh SFX: improve

Finding: one 0.4 s clip (`stinger-standard-whoosh.wav`, from the retired red-slash stinger) is reused 7 to 10 times per Short (Short 06 has 10). The vault rule asks for "a soft whoosh on a beat's entry", about 4 dB under the first approved level, never over a word. Ten identical hits in under 60 s is the likeliest "rough" thing in the batch. Whether the level is right is not verified (mix uses `whoosh_db -14`).
Recommendation: a small own family of 3 to 4 short whooshes plus a seeded picker, and cap hits at the b-roll beats only. Two sourcing routes, both low effort:
- Synthesize in code (filtered noise sweeps), deterministic and no licence question. Preferred for automation.
- A CC0 pack from Freesound. Freesound states CC0 needs no credit; CC-BY needs credit; CC-BY-NC forbids earning money, so filter to CC0 only (freesound.org/help/faq).
Not recommended for now: ElevenLabs SFX. Its terms allow commercial use only where the plan permits it and forbid distributing isolated audio, and the page does not say which plans qualify (elevenlabs.io/sound-effects-terms). Verify the plan before using it.
Mixkit and Pixabay are described as free for commercial use without credit by secondary sources, but the Mixkit licence page did not render its terms for me. Treat both as unverified until read per item.

### 2. Tick SFX: improve with #1

Finding: a synthesized 1900 Hz decaying sine at -30 dB, three per Short, identical every time. Fine as a family sound, but the same pitch repeated reads mechanical. Recommendation: 2 to 3 pitch variants picked by seed, same synthesis, no new asset.

### 3. Red slash and chapter runner: replace

Finding: the vault "Known gaps" still lists the red slash in the chapter runner, and `template.py` says the pixel break is the only transition, no red slash. The 261201 recap v8 plan and the approved stinger (`stinger-standard.mov`, approved 13 Nov) pre-date the 2 Dec template. Recommendation: replace the slash with `pixel.py` in the runner so one transition is used everywhere. Removes a second render path and a second SFX. Needs Vincent's go because the stinger was approved on 13 Nov and the template overrides it.

### 4. Pixel break render cost: keep, add a cache

Finding: only 540p previews exist; 1080p60 render time and recap run time are unmeasured. The break is deterministic (seeded, numpy/Pillow/ffmpeg), so the frames can be rendered once per direction and size, then reused. Recommendation: measure first, then cache the alpha frames. Design and timing stay as approved.

### 5. Music: keep On The Flip, fix the record

Findings:
- The track was matched to the YouTube Audio Library by duration; it has no title tags, and the local LICENSE note says it was not re-checked.
- YouTube's help page says tracks under the standard licence need no credit (use the "Attribution not required" filter), Creative Commons tracks need an artist credit in the description, and Partner Program creators can monetize Audio Library music. The page does not cover use outside YouTube (support.google.com/youtube/answer/3376882). Cross-posts to LinkedIn and X are therefore unverified.
- The plan says -28 dB entering at 8 s; `template.py` says a flat -40 dB from 0 s. The template is the newer source of truth, but the plan was not updated.
- The second bed on file (`let-it-ride`) measures peak above 0 dBFS in the source (+0.6 dBFS); do not use it without a limiter.
Recommendation: keep the bed. Record the exact Audio Library title and licence type in the licence note. Update the plan's music line. For off-YouTube cross-posts, either confirm in YouTube Studio that the track is "attribution not required", or fall back to a CC0 bed. A bed variant per format is optional, not needed.

### 6. B-roll cards: keep, add a licensed icon base

Finding: Short b-roll is icon cards in brand colours rendered from HTML/SVG, deterministic and already scripted. Rough spots are process, not look: credits for 9 clips are unverified, the mascot beat was skipped for lack of an asset, the card position differs between docs (x28/y630 in a manifest, `broll_xy` [238,1250] in `mix.py`), and the phone safe line (y1248) is unchecked.
Recommendation: keep the pipeline, and source icons from an MIT set with a GitHub-confirmed licence: Tabler Icons (MIT) or Phosphor (MIT) (GitHub licence API, checked today). Lucide's repo reports a custom licence file; read it before use. Add a one-line credit/licence field to `assets/manifest.json` per card. Fix the position to one value in the manifest schema. Use LottieFiles animations only after reading the Lottie Simple License, since sources disagree on attribution (help.lottiefiles.com); AI-generated art stays no text, faces or logos per the vault generation rules.

### 7. Short covers: script the repeats

Finding: covers are a manual Codex image-generation step per Short, composited with a real asterisk at x880/y345, and the `_previous` folders show up to seven rebuilds. Recommendation: keep the look; script the composite and the safe-margin check so only the generation step is manual. Estimated saving is unmeasured.

### 8. Motion engine: park

HyperFrames (HeyGen, Apache-2.0 per its GitHub licence) renders HTML to MP4 deterministically and is a possible replacement for the Playwright frame loop. The vault already allows it. The current loop works, so switching only pays off if render time becomes the bottleneck. Remotion's repo reports a custom licence and its docs page did not state who needs a paid licence; do not adopt it without reading that.

## Open items for Vincent

1. Go-ahead to replace the red slash with the pixel break everywhere (#3)?
2. OK to synthesize the SFX family in code rather than buy or download (#1, #2)?
3. Which music licence record do we trust: re-check in YouTube Studio, or move cross-posts to a CC0 bed (#5)?

## Unverified

The recap script count for the 1080p change; whether any past upload was 720p; Mixkit and Pixabay SFX terms (page did not render); ElevenLabs plan eligibility; YouTube Audio Library use outside YouTube; Lucide and Remotion licence text; every "rough" call above, since no render was watched or listened to; time savings.

## Sources

- YouTube Audio Library help: https://support.google.com/youtube/answer/3376882
- Freesound FAQ: https://freesound.org/help/faq/
- ElevenLabs Sound Effects terms: https://elevenlabs.io/sound-effects-terms
- Mixkit licence: https://mixkit.co/license/
- LottieFiles help: https://help.lottiefiles.com
- Licences read from the GitHub API: tabler/tabler-icons (MIT), phosphor-icons/core (MIT), heygen-com/hyperframes (Apache-2.0), lucide-icons/lucide and remotion-dev/remotion (custom, not read)
- Vault `brand/editing.md` (SFX rule, Known gaps), `editing/scripts/template.py`, `shorts/mix.py`, 261201 plans
