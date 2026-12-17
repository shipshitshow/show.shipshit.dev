# Dual render

`dual.py` takes one finished master and writes two copies that share the same audio and the same quality: a clean YouTube copy with no captions, and an X copy with the captions burned in. Run the [package check](../package/README.md) with the report after rendering. Stdlib Python plus ffmpeg (an `ffmpeg-full` build with libass is found like `shorts/common.py` does). Pillow is needed to fit the captions and is imported only then.

Nobody listens to the output when the script runs. Loudness is measured, not heard: listen to both copies before posting.

```bash
python3 editing/scripts/render/dual.py MASTER --captions FILE --out DIR [--profile landscape|stacked|full] [--caption-offset S]
python3 editing/scripts/render/dual.py --episode <dir|YYMMDD>      # master out/video/final/video-final.mp4 and its .capsw.json
python3 editing/scripts/render/dual.py MASTER --captions FILE --out DIR --dry-run   # print the ffmpeg commands, write nothing
python3 -m unittest discover -s editing/scripts/render -p 'test_*.py'               # tests (also run in CI)
```

`--name` sets the file stem (default the master's), `--no-verify` skips the video hash and loudness re-measure, `--caption-offset S` adds seconds to every caption time (use `-300` when the master is a slice that starts at 300 s of the episode; captions outside the slice are dropped). It refuses to overwrite existing outputs.

## Outputs

| File | What it is |
|---|---|
| `<name>-youtube.mp4` | video stream copied from the master (no re-encode, no captions), the shared audio, `+faststart` |
| `<name>-x.mp4` | video re-encoded once (libx264 crf 16, preset medium, yuv420p, source size, frame rate and colour tags, no downscale and no size cap) with the captions burned in, the same audio stream, `+faststart` |
| `<name>-captions.ass` | the caption file the X copy was burned from |
| `<name>-audio.m4a` | the shared audio, only when it had to be normalised |
| `dual-report.json` | what was done and measured: caption extent and violations, loudness before and after for both files, video hash check, durations. `../package/check.py` reads its caption `extent` |

## Audio

One encode, muxed into both files, so the two copies cannot differ in sound. The target is the Shorts one: -14 LUFS integrated, true peak at most -1.5 dBTP (the same `finalize.py` measurement the Shorts use).

- Master already on target (integrated within 0.5 LU of -14, true peak at or below -1.45): its audio is copied unchanged.
- Otherwise: two-pass `loudnorm` (linear), `alimiter` with a -2.0 dB ceiling (the true peak lands under -1.5 after the AAC encode; a -1.5 ceiling measured -1.43), resample to 48 kHz, AAC 256k.

## Captions

Use the [shared X caption design](https://github.com/shipshitshow/vault/blob/master/brand/editing.md#tweet-and-x-copy). Keep the SRT for YouTube. If only phrase times exist, align against the final audio first. For example, with a local whisper.cpp model, run the following in a fresh episode work folder.

```bash
ffmpeg -i "$MASTER" -vn -ac 1 -ar 16000 -c:a pcm_s16le final.wav
whisper-cli -m "$MODEL" -f final.wav -ml 1 -sow -oj -of final
```

Check names, splits and word boundaries against the edit. Pass the corrected word-level JSON with `--captions`, or supply `[[word, start, end], ...]` in seconds. To keep hand-edited beats use `<master>.capsw.json` with `[[a, b, text, [[word, start], ...]], ...]`. Never spread phrase duration evenly across the words. Missing or inconsistent timing stops the export.

- All profiles use one to three uppercase Arial Bold words, a 3 px dark outline and shadow, white neighbours and the spoken word in red (#E83B3B). Landscape starts at y852 with a 62 px cap height on 1080p. The renderer measures width, reduces the size and splits at word boundaries as needed.
- Preview a short encode before the full pass. Check speech, screen shares, logos, lower thirds and cutaways. Adjust placement for any collision and recheck the composite. The measured safe zone cannot detect changing graphics.
- Check the X export against the clean master for resolution, frame rate and audio. Verify five spoken words per chapter within 0.1 seconds. Pass the matching `dual-report.json` to the package check and follow the [native handoff](../../../docs/show-prep/edit-style.md#native-x-recap-handoff).

## Files

| File | What it is |
|---|---|
| `dual.py` | caption parsing and fitting, the ASS file, the audio decision, the ffmpeg commands and the CLI |
| `test_dual.py` | unit tests, stdlib only (Pillow measuring is injected), no media |
