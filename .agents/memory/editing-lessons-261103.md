# Editing lessons from episode 261103 (apply to the next episode)

last_verified: 2026-11-05

Source: Vincent's messages on 2026-11-04/05 while reviewing v8d and v8e, plus coordinator relays. Vincent called episode 261103 done and moved these to "next time". The upload is v8e, per the coordinator.

## Decisions for next time

1. **No zoom on the people.** Vincent finds the zoom on the speakers annoying and distracting for no reason. Do not zoom or punch in on the cams. Use a static layout. Check what exactly zooms in the v7b layout before copying it, because I did not isolate that layer.
2. **B-roll covering the full frame is fine.** Vincent picked v8e (all 18 cutaways full-frame at 1920x1080) as the cut to upload, as relayed by the coordinator. What he disliked was the zoom on the people (rule 1), not full-frame b-roll. v8d (cam column or half-frame box under the faces) was the alternative. His quote, for context: "why not covering the full video? you want to keep the people visible?" then "people should stay on screen: yes, because of the zoom. not for the broll."
3. **Animate, do not use still images.** Replace static images with SVG animation. Vincent expects Codex CLI to generate it. Not verified yet: that Codex produces good SVG animation, and the render path from SVG to video frames. Test a small SVG animation through to a rendered clip before promising it. Real screen captures (docs pages, GitHub, php.net) stay static.
4. **Carried-over rules from this episode:**
   - Hard cuts only. No fades or dissolves.
   - No title cards or splash cards.
   - Illustrations have no text, faces or brands, and use muted red accents.
   - Shots run 3-4 s, and the first 59.2 s of a cold open stay clear.
   - Log every generated image in the project's `assets/manifest.json` with prompt, tool, date and rights.

## Where things are

- Upload folder: `editing/projects/261103/video/final/` (video.mp4 is v8e, plus captions, transcript, chapters, name check, cleanup log).
- Build: `editing/projects/261103/video/outputs/work/v8e/` (`build_v8e.py`). Older versions went to Trash on 2026-11-05; their scripts, cutlists, captions and `v8d/timestamps-v8d.md` (chapters and the 18 cutaway windows) are in `work/archive-notes/`. The v8e build script reads chunks that were also trashed, so a rebuild needs the Trash contents or a fresh run of the earlier scripts.
- Encoding recipe used for the chunked builds: x264 CRF 16, 60 fps, yuv420p, bt709 tv range, MPEG-TS chunks concatenated with `-c copy`.
