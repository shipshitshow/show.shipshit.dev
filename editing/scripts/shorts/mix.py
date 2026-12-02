#!/usr/bin/env python3
"""Mix a Short: music bed, whoosh and tick SFX under the voice, plus the b-roll cards over the picture.

Runs between the render (stacked.py / build.py -> video-prenorm.mp4) and finalize.py. Every level and timing comes
from short.json "mix" so a Short is rebuilt from its config, not from a one-off shell script:

  "mix": {
    "music": "music/on-the-flip_the-grey-room-density-and-time.mp3",   # relative to the brand _assets folder
    "music_db": -33, "music_start_ms": 0, "music_fade_in": 0.4, "music_fade_out": 3.3,
    "music_offset_s": 35.1,        # where in the track the bed starts; default from the slug number (music_offset)
    "whoosh_db": -14, "whooshes_ms": [1440, 4740],
    "tick_db": -30,   "ticks_ms": [17900],
    "broll_xy": [238, 1250]                                               # card overlay (below the captions, full layout); omit for no b-roll frames
  }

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

FF = os.environ.get("FFMPEG", "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg")
FP = os.environ.get("FFPROBE", "/opt/homebrew/opt/ffmpeg-full/bin/ffprobe")
BRAND = Path(os.environ.get("SHIPSHITSHOW_CONTENT_ROOT", "~/content/brands/shipshitshow")).expanduser()
DEFAULTS = {"music": "music/on-the-flip_the-grey-room-density-and-time.mp3", "music_db": -33, "music_start_ms": 0,
            "music_fade_in": 0.4, "music_fade_out": 3.3, "music_offset_s": None, "whoosh": "transitions/stinger-standard-whoosh.wav",
            "whoosh_db": -14, "whooshes_ms": [], "tick_db": -30, "ticks_ms": [], "broll_xy": [238, 1250]}
STEREO = "aresample=48000,aformat=channel_layouts=stereo"


def music_offset(slug, track_len, n_shorts=8, longest=60.0):
    """Start point (s) in the music track for Short `slug`: Shorts 01..08 spread evenly over the track, each with
    room for a `longest`-second Short before the end, so neighbouring Shorts never open on the same bars."""
    m = re.match(r"(\d+)", slug)
    n = int(m.group(1)) if m else 1
    span = max(track_len - longest, 0.0)
    return int(((n - 1) % n_shorts) * span / (n_shorts - 1) * 10) / 10   # floor to 0.1 s: never past the end


def probe_len(path):
    return float(subprocess.run([FP, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                                capture_output=True, text=True, check=True).stdout)


def build_filter(mix, n_before, dur, broll):
    """Pure: (filter_complex text, extra input files in order). Inputs 0 = prenorm, 1 = b-roll frames (if any),
    then the music, then one input per whoosh and per tick. Voice stays at weight 1."""
    first = 2 if broll else 1
    fc = [f"[0:a]{STEREO}[v]"]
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
            fc.append(f"[{idx}:a]{STEREO},volume={db}dB,adelay={int(d)}|{int(d)}[s{idx}]")
            labels.append(f"[s{idx}]")
            idx += 1
    weights = " ".join(["1"] * len(labels))
    fc.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=first:weights='{weights}':normalize=0:dropout_transition=0[a]")
    if broll:
        x, y = mix["broll_xy"]
        fc.append(f"[0:v][1:v]overlay={x}:{y}:format=auto:shortest=0:eof_action=pass[vo]")
    return ";".join(fc)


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
    a = ap.parse_args()
    short = Path(a.episode).expanduser() / "out" / "shorts" / a.slug
    work = Path(a.work) if a.work else short / "outputs" / "work"
    cfg = json.loads((short / "short.json").read_text())
    mix = {**DEFAULTS, **cfg.get("mix", {})}
    pre = work / "video-prenorm.mp4"
    out = Path(a.out) if a.out else work / "video-mixed.mp4"
    dur = float(subprocess.run([FP, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(pre)],
                               capture_output=True, text=True, check=True).stdout)
    frames = work / "bfr"
    broll = frames.is_dir() and any(frames.glob("f*.png")) and cfg.get("mix", {}).get("broll_xy") is not None
    ins = ["-i", str(pre)]
    if broll:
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
    fc = build_filter(mix, 0, dur, broll)
    maps = ["-map", "[vo]"] if broll else ["-map", "0:v"]
    cmd = [FF, "-hide_banner", "-v", "error", "-y", *ins, "-filter_complex", fc, *maps, "-map", "[a]",
           "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-r", "30", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-t", f"{dur:.3f}", "-movflags", "+faststart", str(out)]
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
