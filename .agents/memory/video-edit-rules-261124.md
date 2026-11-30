# Video edit rules from episode 261124 (copy of the brand memory)

# Ship Sh*t Show: memory index

Read `video_edit_rules.md` before touching any episode video, recap or intro.

- [video_edit_rules.md](video_edit_rules.md): cut, transition, mix and delivery rules (last_verified 2026-11-25, episode 261124)

---

---
name: video_edit_rules
description: Rules Vincent set while editing the 261124 recap; apply to every future episode edit
last_verified: 2026-11-25
---

## Picture
- Original 16:9 two-shot from the UNGRADED `raw/<ep>.mp4`. Never split hosts into separate crops or use the graded copy.
- Hard cuts everywhere by default.
- Pixel transitions ONLY at: the opening (0 s) and the start of each chapter/act (act 2 onward). NEVER inside the intro (cold open to welcome, welcome to close are plain hard cuts, including right after the Gemini logo).
- Brand colours only, nothing over faces. White asterisk top-right for the whole video except the pixel opening and the outro.
- Outro: use the existing Ship Sh*t Show branded screener from the previous episode, not a new one.

## Cuts (the lesson of 261124: "Neon" was cut off four times)
- Never trust ASR timestamps or a coarse envelope for an out-point. Whisper small.en even mishears "Gemini Neon".
- Measure every cut against the RAW source's own level envelope: both ends of a kept stretch must sit in true room tone, never inside or just before a word. Check the full word is inside, with ~0.4 s of room tone after it.
- No seam inside a word. No gain automation or fades touching a phrase Vincent named; use a static gain.
- A phrase Vincent says must be in the video if he asks for it (intro: "And Gemini Neon" must be present, one unedited stretch).

## Mix
- Voice about -14.5 LUFS, music bed under it, sidechain ducked, limiter. Recipe lives in the episode's `work/rv*/mkmix*.sh`.

## Workflow (Vincent is angry when this is slow or wrong)
- When he asks to fix one part, touch ONLY that part. Re-encode just that section with the same hardware codec settings (h264_videotoolbox, 14M, GOP 12), stream-copy the rest, join with the concat demuxer, reuse the audio. Takes seconds, not 20 minutes.
- No 720p renders unless asked. No sending video files unless asked. No test clips.
- Output goes in `out/video/outputs/previews/`, one file, newest version only: delete the previous version after the new one is verified. Reveal in Finder, selected and frontmost (use osascript if the reveal tool is refused).
- Verify before claiming: duration, frame count, bit-identical frames outside the edit, decode check at the join, levels around each new cut. Say plainly what was not tested.
- Report once, short, lead with the result. Do not ask Vincent questions.
