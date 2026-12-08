#!/usr/bin/env python3
"""Mix a Short: music bed, whoosh and tick SFX under the voice, plus the b-roll cards over the picture.

Runs between the render (stacked.py / build.py -> video-prenorm.mp4) and finalize.py. Every level and timing comes
from short.json "mix" so a Short is rebuilt from its config, not from a one-off shell script:

  "mix": {
    "music": "music/on-the-flip_the-grey-room-density-and-time.mp3",   # relative to the brand _assets folder
    "music_db": -40, "music_start_ms": 0, "music_fade_in": 0.4, "music_fade_out": 3.3,
    "music_offset_s": 35.1,        # where in the track the bed starts; default from the slug number (music_offset)
    "whoosh_db": -14, "whooshes_ms": [1440, 4740],
    "tick_db": -30,   "ticks_ms": [17900],
    "broll_xy": [238, 1250],                                              # card overlay (below the captions, full layout); omit for no b-roll frames
    "open": true                   # the template opening (default); false or --no-open for none
  }

Every music value defaults to the shared design template (editing/scripts/template.py), which the recaps use too.

Opening (template.OPEN): the asterisk wallpaper plate, no text, held 0.2 s, then the pixel break into the first shot,
made by transitions/pixel.py `open --segment-only` from the pre-mix render. The opening goes in here, not after
finalize, so the music still starts at 0 s under the plate: the picture after the break, the voice and every SFX
move later by the hold, the music does not.

The music plays from 0 s (Vincent, 2026-12-02: no silent intro, quieter bed) and each Short of an episode starts
it at a different point of the track, so a viewer who swipes through the Shorts does not hear the same opening bars
every time. The offset is fixed per Short (from its slug number), never random within one Short.

The voice is mixed at unity: amix gets `weights` and `normalize=0`, and the result is checked after the build. The
build fails if the left and right channels of the mix do not match (the voice is dual mono) or if the whole mix is
more than 1 dB quieter than the pre-mix render (the voice dropped), which is the fault that made Shorts 6 to 8 sound
like two voices.

Usage: mix.py <slug> --episode $EP [--out FILE] [--assets DIR] [--work DIR]
Writes <short>/outputs/work/video-mixed.mp4 (or --out); then run finalize.py --in <that file>.
"""
import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import template as T  # noqa: E402  (the shared design template: Shorts and recaps)

FF = os.environ.get("FFMPEG", "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg")
FP = os.environ.get("FFPROBE", "/opt/homebrew/opt/ffmpeg-full/bin/ffprobe")
BRAND = Path(os.environ.get("SHIPSHITSHOW_CONTENT_ROOT", "~/content/brands/shipshitshow")).expanduser()
PIXEL = Path(__file__).resolve().parents[1] / "transitions" / "pixel.py"
DEFAULTS = {"music": T.MUSIC["track"], "music_db": T.MUSIC["db"], "music_start_ms": T.MUSIC["start_ms"],
            "music_fade_in": T.MUSIC["fade_in"], "music_fade_out": T.MUSIC["fade_out"], "music_offset_s": None,
            "whoosh": "transitions/stinger-standard-whoosh.wav", "whoosh_db": -14, "whooshes_ms": [], "tick_db": -30,
            "ticks_ms": [], "broll_xy": [238, 1250], "open": True}
FPS = 30
STEREO = "aresample=48000,aformat=channel_layouts=stereo"


music_offset = T.music_offset   # Shorts 01..08 spread over the track (template.py)


def probe_len(path):
    return float(subprocess.run([FP, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                                capture_output=True, text=True, check=True).stdout)


def build_filter(mix, n_before, dur, broll, opening=None):
    """Pure: filter_complex text. Inputs 0 = prenorm, 1 = b-roll frames (if any), then the music, then one input
    per whoosh and per tick, then the opening segment (if any). Voice stays at weight 1. `dur` is the output length.

    opening = {"hold": s, "reveal": s, "input": index}: the segment (wallpaper for `hold`, then the pixel break over
    the first `reveal` s of the render) replaces the start of the picture; the voice and SFX move later by `hold`,
    the music does not (it plays from 0 s under the plate)."""
    first = 2 if broll else 1
    shift = int(round(opening["hold"] * 1000)) if opening else 0
    delay = f",adelay={shift}|{shift}" if shift else ""
    fc = [f"[0:a]{STEREO}{delay}[v]"]
    labels = ["[v]"]
    music_len = max(dur - mix["music_start_ms"] / 1000, 1)   # the bed runs to the end; -stream_loop covers long Shorts
    fade_out_at = dur - mix["music_fade_out"] - 0.0
    off = mix.get("music_offset_s") or 0
    fc.append(f"[{first}:a]{STEREO},atrim=start={off:.2f}:duration={music_len:.3f},asetpts=PTS-STARTPTS,"
              f"volume={mix['music_db']}dB,"
              f"afade=t=in:st=0:d={mix['music_fade_in']},adelay={mix['music_start_ms']}|{mix['music_start_ms']},"
              f"afade=t=out:st={fade_out_at:.2f}:d={mix['music_fade_out']},apad[m]")
    labels.append("[m]")
    idx = first + 1
    for key, db, src in (("whooshes_ms", mix["whoosh_db"], "whoosh"), ("ticks_ms", mix["tick_db"], "tick")):
        for d in mix[key]:
            fc.append(f"[{idx}:a]{STEREO},volume={db}dB,adelay={int(d) + shift}|{int(d) + shift}[s{idx}]")
            labels.append(f"[s{idx}]")
            idx += 1
    weights = " ".join(["1"] * len(labels))
    fc.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=first:weights='{weights}':normalize=0:dropout_transition=0[a]")
    pic = "[0:v]"
    if broll:
        x, y = mix["broll_xy"]
        pic = "[bo]" if opening else "[vo]"
        fc.append(f"[0:v][1:v]overlay={x}:{y}:format=auto:shortest=0:eof_action=pass{pic}")
    if opening:   # b-roll goes on first, on the render's own timeline; then the segment replaces the first frames
        fc.append(f"{pic}trim=start={opening['reveal']:.4f},setpts=PTS-STARTPTS,fps={FPS},setsar=1,format=yuv420p[body]")
        fc.append(f"[{opening['input']}:v]fps={FPS},setsar=1,format=yuv420p[op]")
        fc.append("[op][body]concat=n=2:v=1:a=0[vo]")
    return ";".join(fc)


def make_opening(pre, seg):
    """Write the template opening segment for render `pre`; return its {"hold", "reveal"} in seconds."""
    o = T.OPEN
    cmd = [sys.executable, str(PIXEL), "open", str(pre), "-o", str(seg), "--segment-only", "--style", o["style"],
           "--hold", str(o["hold"]), "--dur", str(o["dur"]), "--seed", str(o["seed"]), "--mark" if o["mark"] else "--no-mark"]
    subprocess.run(cmd, check=True)
    frames = int(subprocess.run([FP, "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
                                 "stream=nb_read_frames", "-of", "csv=p=0", str(seg)],
                                capture_output=True, text=True, check=True).stdout.strip())
    hold_n = int(round(o["hold"] * FPS))
    return {"hold": hold_n / FPS, "reveal": (frames - hold_n) / FPS}


def lufs_and_corr(path, start=None, dur=None):
    """Integrated loudness (LUFS) and L/R correlation of the file's audio; used for the post-build checks."""
    pre = ["-ss", str(start)] if start else []
    pre += ["-t", str(dur)] if dur else []
    out = subprocess.run([FF, "-hide_banner", "-nostats", *pre, "-i", str(path), "-vn", "-af", "ebur128", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    lufs = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", out.split("Summary")[-1])[0])
    st = subprocess.run([FF, "-hide_banner", "-nostats", *pre, "-i", str(path), "-vn", "-af",
                         "pan=mono|c0=c0-c1,astats=metadata=0:measure_perchannel=none", "-f", "null", "-"],
                        capture_output=True, text=True).stderr
    rms = re.findall(r"RMS level dB:\s+(-?[\d.inf]+)", st)
    side = float(rms[-1]) if rms and rms[-1] != "-inf" else -120.0
    return lufs, side


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slug")
    ap.add_argument("--episode", required=True)
    ap.add_argument("--out")
    ap.add_argument("--assets", default=str(BRAND / "_assets"))
    ap.add_argument("--work")
    ap.add_argument("--no-open", dest="open", action="store_false", default=None, help="no template opening")
    a = ap.parse_args()
    short = Path(a.episode).expanduser() / "out" / "shorts" / a.slug
    work = Path(a.work) if a.work else short / "outputs" / "work"
    cfg = json.loads((short / "short.json").read_text())
    mix = {**DEFAULTS, **cfg.get("mix", {})}
    if a.open is not None:
        mix["open"] = a.open
    pre = work / "video-prenorm.mp4"
    out = Path(a.out) if a.out else work / "video-mixed.mp4"
    dur = float(subprocess.run([FP, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(pre)],
                               capture_output=True, text=True, check=True).stdout)
    frames = work / "bfr"
    broll_file = mix.get("broll_file")
    broll_mov = None
    if broll_file:
        bp = Path(broll_file).expanduser()
        broll_mov = bp if bp.is_absolute() else work / bp
        if not broll_mov.is_file():
            sys.exit(f"error: mix.broll_file not found: {broll_mov}")
    broll_pngs = frames.is_dir() and any(frames.glob("f*.png"))
    broll = (broll_mov is not None or broll_pngs) and cfg.get("mix", {}).get("broll_xy") is not None
    ins = ["-i", str(pre)]
    if broll:
        if broll_mov is not None:
            ins += ["-i", str(broll_mov)]
        else:
            ins += ["-framerate", "30", "-start_number", "0", "-i", str(frames / "f%05d.png")]
    ins += ["-stream_loop", "-1", "-i", str(Path(a.assets) / mix["music"])]
    for _ in mix["whooshes_ms"]:
        ins += ["-i", str(Path(a.assets) / mix["whoosh"])]
    for _ in mix["ticks_ms"]:
        ins += ["-i", str(work / "tick.wav")]
    track = probe_len(Path(a.assets) / mix["music"])
    if mix["music_offset_s"] is None:
        mix["music_offset_s"] = music_offset(a.slug, track)
    if mix["music_offset_s"] + dur > track:
        print(f"note: music offset {mix['music_offset_s']:.1f}s + {dur:.1f}s runs past the {track:.1f}s track; it loops")
    print(f"music: {mix['music']} from {mix['music_offset_s']:.1f}s at {mix['music_db']} dB, in at {mix['music_start_ms']} ms")
    opening = None
    if mix["open"]:
        seg = work / "open-seg.mp4"
        opening = make_opening(pre, seg)
        ins += ["-i", str(seg)]
        opening["input"] = (2 if broll else 1) + 1 + len(mix["whooshes_ms"]) + len(mix["ticks_ms"])
        print(f"opening: wallpaper {opening['hold']:.2f}s, pixel break over the first {opening['reveal']:.2f}s")
    out_dur = dur + (opening["hold"] if opening else 0)
    fc = build_filter(mix, 0, out_dur, broll, opening)
    maps = ["-map", "[vo]"] if (broll or opening) else ["-map", "0:v"]
    cmd = [FF, "-hide_banner", "-v", "error", "-y", *ins, "-filter_complex", fc, *maps, "-map", "[a]",
           "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-r", "30", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-t", f"{out_dur:.3f}", "-movflags", "+faststart", str(out)]
    subprocess.run(cmd, check=True)
    pre_l, _ = lufs_and_corr(pre)              # music runs from 0 s, so compare the whole file: the bed only adds
    out_l, side_all = lufs_and_corr(out)
    print(f"pre-mix {pre_l:.1f} LUFS, mix {out_l:.1f} LUFS; L-R side {side_all:.1f} dB")
    if out_l < pre_l - 1:
        sys.exit(f"voice dropped {pre_l - out_l:.1f} dB in the mix")
    if side_all > -40:
        sys.exit(f"left and right channels differ (side {side_all:.1f} dB): voice would sound doubled")
    print(f"mixed -> {out}")


if __name__ == "__main__":
    main()
