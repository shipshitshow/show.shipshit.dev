#!/usr/bin/env python3
"""Build one Short (pre-loudnorm) in the solo layout: the active speaker fills the frame, no split view.

Replaces the stacked two-panel look for Shorts where one person talks at a time. Each seg shows only the speaker's
cam tile, cropped tall (a head-and-torso window) and scaled to the full 1080 width, so the face is 2x to 3x bigger
than in a half-frame panel. When the speaker changes (Short with two voices) the cut is a hard cut, same as every
other join. Karaoke word captions, the red asterisk, 18 ms audio fades and the `tail` hold are the same as in
stacked.py / build.py, and the cut is timed by piece_frames, so A/V sync is unchanged.

The b-roll card is NOT burned in here: mix.py overlays the rendered frames at mix.broll_xy. `card` picks the layout
(LAYOUTS below):
  full    default: the speaker fills the whole 1080x1920 frame (a 279x496 9:16 window, no charcoal band), captions
          under the chin, the b-roll on the chest under the captions at [238, 1250] (no card background), optional
          full-screen cutaways from solo.cutaways
  bottom  panel on top (y0 0, 1080x990), captions on the chest, card in a charcoal zone under the panel at [28, 980]
  top     captions and card in a top band (card at [28, 390]), panel from y690 to the bottom
  none    no card, 1080x1296 panel, captions on the chest

short.json "solo" block (all optional):
  "solo": {
    "card": "full",                     # layout / card zone
    "speaker": "M",                     # default speaker for segs without "spk"
    "w": 420,                           # fallback crop width, source px, for a layout that sets none (full does: 279);
                                        # panel is 1080 x 1080*h/w
    "full": {"tiles": {"M": [x, y]}},   # per-layout overrides of w, h, y0, cap_cy, broll_xy, ast, tiles
    "cutaways": "bfr-full",             # full-screen b-roll: 1080x1920 RGBA frames f%05d.png in <work>/<dir>,
                                        # laid over the speaker under the asterisk and captions
    "cutaway_bg": "charcoal",           # ground under the cutaway art (CUTAWAY_BG below; template.CUTAWAY)
    "cutaway_masks": "masks"            # "behind" only: person mattes f%05d.png in <work>/<dir> (person_mask.swift)
  }
The red asterisk is top right in every layout (build.AST, cx 820 cy 460) unless a layout or short sets "ast".
Per-seg "spk": "V" | "M" | "J" overrides the default speaker for that seg.

Cutaway grounds (solo.cutaway_bg). The art frames carry their own ground for "charcoal"; the others want art rendered on
a transparent page, and switch on only while an art frame has any visible pixel:
  charcoal  full-size brand-charcoal grid animation laid straight over the speaker, hard cut in/out, with karaoke
            captions and red asterisk on top (the template default, 9 Dec 2026; keep beats snappy at 1.5–3.0 s)
  blur      legacy: the speaker's own shot under the art (Gaussian-blurred only if template.BLUR_SIGMA > 0)
  dark      legacy: the same shot at 55 % brightness, so the art reads better
  behind    legacy: dimmed ground, then the art, then the speaker cut out by a person matte on top: the art sits in the
            room behind the speaker instead of covering them. Make the mattes from the speaker-only cut:
              solo.py <slug> --episode $EP --speaker-only            # writes <work>/speaker.mp4
              swift person_mask.swift <work>/speaker.mp4 <work>/masks

Usage:
  solo.py <slug> --episode $EP [--card full|top|bottom|none] [--still T] [--out FILE] [--work DIR]
          [--config FILE] [--source FILE] [--graded] [--font TTF] [--chrome PATH] [--speaker-only]
Writes <short>/outputs/work/video-prenorm.mp4 (or --out); with --still, one frame to <work>/still.png (the b-roll
frame at that time is composited at the layout's broll_xy, if <short>/outputs/work/bfr exists).
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common as C
from common import AAC, CANVAS, FPS, UNSHARP, X264
from stacked import RED_NAME, caption_state, karaoke_spans, piece_frames, probe_size, word_colors

W, H = CANVAS
CHARCOAL = "0x1B1B1B"
PAD_S = 0.2
LABEL_STRIP = {"V": (52, 240, 465, 528), "M": (972, 1115, 448, 528), "J": (512, 805, 1000, 1056)}   # x0 x1 y0 y1
TILE_BOX = {"V": (52, 24, 948, 528), "M": (972, 24, 1868, 528), "J": (512, 552, 1408, 1056)}
TILE_BOX_2HOST = {"V": (0, 0, 960, 1080), "M": (960, 0, 1920, 1080), "VS": (0, 0, 480, 540), "MS": (0, 540, 480, 1080)}
# One layout per b-roll card zone. The panel is the speaker's crop scaled to 1080 wide (1080*h/w tall) at y0; any rest of
# the 1920 frame is brand charcoal.
#   full:   279x496 is exactly 9:16, so the panel is the whole 1920 frame (Vincent, 2026-12-02: speaker full screen, no
#           empty bands, the animation below the captions). Captions sit under the chin, the card on the chest under them.
#   bottom: panel on top (y0..990), captions on the chest, card in the charcoal under the panel (inside the y1248 safe line)
#   top:    captions at the top of the safe zone, card under them, panel from y690 down
#   none:   no card; tallest panel, captions on the chest
LAYOUTS = {
    "full": {"w": 279, "h": 496, "y0": 0, "cap_cy": 1180, "broll_xy": [238, 1250],
             "tiles": {"V": [280, 24], "M": [1210, 24], "J": [808, 552]}},
    "bottom": {"h": 385, "y0": 0, "cap_cy": 900, "broll_xy": [28, 980],
               "tiles": {"V": [240, 24], "M": [1165, 60], "J": [720, 600]}},
    "top": {"h": 478, "y0": 690, "cap_cy": 335, "broll_xy": [28, 390],
            "tiles": {"V": [240, 24], "M": [1165, 30], "J": [806, 552]}},
    "none": {"h": 504, "y0": 0, "cap_cy": 1100, "broll_xy": None,
             "tiles": {"V": [240, 24], "M": [1165, 24], "J": [806, 552]}},
}
CAP_CY = {k: v["cap_cy"] for k, v in LAYOUTS.items()}
DEFAULTS = {"w": 420, "speaker": "M", "card": "full"}


# ---- Pure logic (covered by test_solo.py) -----------------------------------------------------------
def solo_spec(cfg, src_size=(1920, 1080)):
    """Merge cfg["solo"] over DEFAULTS and validate. Returns the spec plus "ph", the panel height."""
    user = cfg.get("solo") or {}
    card = user.get("card", DEFAULTS["card"])
    if card not in LAYOUTS:
        raise ValueError(f"card must be one of {sorted(LAYOUTS)}, got {card!r}")
    lay = {**LAYOUTS[card], **(user.get(card) or {})}
    top = {k: v for k, v in user.items() if k in DEFAULTS or k in ("ast", "tile_boxes")}
    tb_opt = top.get("tile_boxes")
    if tb_opt == "2host":
        boxes = TILE_BOX_2HOST
        default_tiles = {"V": [176, 0], "M": [1038, 24]}
    elif isinstance(tb_opt, dict):
        boxes = {k: tuple(v) for k, v in tb_opt.items()}
        default_tiles = {}
    else:
        boxes = TILE_BOX
        default_tiles = LAYOUTS[card]["tiles"]
    # defaults, then the short's top-level keys, then the layout's own values (its built-ins and the short's per-layout block)
    spec = {**DEFAULTS, **top, **lay, "card": card, "tiles": {**default_tiles, **lay.get("tiles", {})}, "_boxes": boxes}
    w, h = spec["w"], spec["h"]
    if not (isinstance(w, int) and isinstance(h, int) and w > 0 and h > 0):
        raise ValueError(f"crop size must be positive integers, got {w}x{h}")
    spec["ph"] = round(W * h / w)
    if spec["y0"] < 0 or spec["y0"] + spec["ph"] > H:
        raise ValueError(f"panel {W}x{spec['ph']} at y{spec['y0']} does not fit the {W}x{H} frame")
    for k, coords in spec["tiles"].items():
        if k not in boxes:
            raise ValueError(f"unknown speaker {k!r}; use {', '.join(boxes)}")
        x, y, cw, ch = (coords[0], coords[1], coords[2], coords[3]) if len(coords) == 4 else (coords[0], coords[1], w, h)
        if x < 0 or y < 0 or x + cw > src_size[0] or y + ch > src_size[1]:
            raise ValueError(f"window {k} [{x}, {y}] {cw}x{ch} falls outside the {src_size[0]}x{src_size[1]} source")
        bx0, by0, bx1, by1 = boxes[k]
        if x < bx0 or y < by0 or x + cw > bx1 or y + ch > by1:
            raise ValueError(f"window {k} [{x}, {y}] {cw}x{ch} leaves the {k} tile {boxes[k]} (it would show a neighbour)")
    return spec


def label_warnings(spec):
    """Speakers whose window overlaps their own name label."""
    if spec.get("tile_boxes"):
        return []
    out = []
    for k, coords in spec["tiles"].items():
        if k not in LABEL_STRIP:
            continue
        x, y = coords[0], coords[1]
        cw, ch = (coords[2], coords[3]) if len(coords) == 4 else (spec["w"], spec["h"])
        lx0, lx1, ly0, ly1 = LABEL_STRIP[k]
        if x < lx1 and x + cw > lx0 and y < ly1 and y + ch > ly0:
            out.append(k)
    return out


def seg_speakers(cfg):
    """Speaker key for each seg: its own "spk", else solo.speaker."""
    default = (cfg.get("solo") or {}).get("speaker", DEFAULTS["speaker"])
    return [s.get("spk", default) for s in cfg["segs"]]


def piece_filter(i, spec, spk, frames):
    """Filter text for piece i: crop the speaker's window, scale to the panel, set it on the charcoal frame, cut to
    exactly `frames` frames (same constant-fps / clone-pad / trim recipe as stacked.piece_filter)."""
    coords = spec["tiles"][spk]
    x, y, cw, ch = (coords[0], coords[1], coords[2], coords[3]) if len(coords) == 4 else (coords[0], coords[1], spec["w"], spec["h"])
    return (f"[{i}:v]crop={cw}:{ch}:{x}:{y},scale={W}:{spec['ph']}:flags=lanczos,{UNSHARP},"
            f"pad={W}:{H}:0:{spec['y0']}:color={CHARCOAL},setsar=1,fps={FPS}:start_time=0,"
            f"tpad=stop_mode=clone:stop_duration={PAD_S},trim=end_frame={frames},setpts=PTS-STARTPTS[l{i}];")


CUTAWAY_BG = ("charcoal", "blur", "dark", "behind")
BLUR_SIGMA = C.T.BLUR_SIGMA   # template.py (0 = sharp speaker, retired sigma=28 blur on 9 Dec 2026)
CUTAWAY_MAX_S = C.T.CUTAWAY_PACE["max_s"]
DARK = 0.55


def cutaway_pace_warnings(wins, max_s=CUTAWAY_MAX_S):
    """Return [(a, b, dur)] for any cutaway window longer than max_s (9 Dec 2026: snappy 1.5–3.0 s beats)."""
    return [(a, b, round(b - a, 2)) for a, b in wins if (b - a) > max_s + 1e-6]


def cutaway_windows(on, fps=FPS):
    """[(t0, t1)] seconds for each run of frames where on[i] is true (t1 is the end of the last frame)."""
    wins, start = [], None
    for i, v in enumerate(list(on) + [False]):
        if v and start is None:
            start = i
        elif not v and start is not None:
            wins.append((start / fps, i / fps))
            start = None
    return wins


def frames_on(cdir):
    """Per frame, whether the RGBA frame in cdir has any visible pixel."""
    from PIL import Image
    return [Image.open(f).getchannel("A").getextrema()[1] > 0 for f in sorted(Path(cdir).glob("f*.png"))]


def cutaway_filter(vc, art, style, wins, mask=None):
    """Filter graph fragment (leading ';') laying the cutaway art input `art` over label `vc`; returns (fc, label).
    charcoal: full-size direct hard-cut overlay (default, 9 Dec 2026). blur/dark/behind: legacy grounds built from the
    speaker shot inside wins. behind needs the person-matte input `mask`."""
    if style not in CUTAWAY_BG:
        raise ValueError(f"solo.cutaway_bg {style!r}: use one of {', '.join(CUTAWAY_BG)}")
    if style == "charcoal":
        return f";[{vc}][{art}:v]overlay=0:0:eof_action=pass[vcut]", "vcut"
    if style == "behind" and mask is None:
        raise ValueError("solo.cutaway_bg behind needs person mattes (solo.cutaway_masks)")
    if not wins:
        return "", vc
    on = "+".join(f"between(t,{a:.3f},{b - 1e-3:.3f})" for a, b in wins)
    fx = []
    if BLUR_SIGMA > 0:
        fx.append(f"gblur=sigma={BLUR_SIGMA}")
    if style in ("dark", "behind"):
        fx.append(f"colorchannelmixer=rr={DARK}:gg={DARK}:bb={DARK}")
    bg_chain = ",".join(fx) if fx else "null"
    n = 3 if style == "behind" else 2
    fc = f";[{vc}]split={n}[cm][cb]{'[cp]' if n == 3 else ''};[cb]{bg_chain}[cg]"
    fc += f";[cg][{art}:v]overlay=0:0:eof_action=pass[ca]"
    top = "ca"
    if style == "behind":
        fc += (f";[{mask}:v]scale={W}:{H}:flags=bicubic,format=gray,gblur=sigma=1.5[ck];[cp][ck]alphamerge[cq]"
               f";[ca][cq]overlay=0:0[cr]")
        top = "cr"
    fc += f";[cm][{top}]overlay=0:0:enable='{on}'[vcut]"
    return fc, "vcut"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug")
    ap.add_argument("--episode", required=True)
    ap.add_argument("--config")
    ap.add_argument("--work")
    ap.add_argument("--out")
    ap.add_argument("--source")
    ap.add_argument("--graded", action="store_true")
    ap.add_argument("--font", default=None)
    ap.add_argument("--chrome")
    ap.add_argument("--card", choices=sorted(CAP_CY), help="override solo.card (b-roll card zone)")
    ap.add_argument("--still", metavar="T", help="write one frame at clip second T to <work>/still.png")
    ap.add_argument("--speaker-only", action="store_true",
                    help="write the cut speaker shot alone (no art, asterisk or captions) to <work>/speaker.mp4")
    args = ap.parse_args()

    try:
        import build as B
    except ImportError as e:
        C.die(f"{e}: solo.py needs Pillow (use a Python that has it, see README.md)")

    cfg, episode, sdir = C.load_short(args.episode, args.slug, args.config)
    if args.card:
        cfg.setdefault("solo", {})["card"] = args.card
    ff, fp = C.find_bin("ffmpeg"), C.find_bin("ffprobe")
    src = C.source_path(cfg, episode, args.source, args.graded)
    work = Path(args.work) if args.work else C.default_work(sdir)
    work.mkdir(parents=True, exist_ok=True)
    tmp = str(work)
    out = args.out or str(sdir / "outputs" / "work" / "video-prenorm.mp4")
    font = args.font or B.CAPFONT
    try:
        spec = solo_spec(cfg, probe_size(fp, src))
    except ValueError as e:
        C.die(str(e))
    for k in label_warnings(spec):
        print(f"warning: the {k} window overlaps the {k} name label; shift x", file=sys.stderr)
    speakers = seg_speakers(cfg)
    missing = [k for k in speakers if k not in spec["tiles"]]
    if missing:
        C.die(f"no window for speaker(s) {sorted(set(missing))}")

    B.overlay(f"{tmp}/ov.png", B.asterisk_png(work, args.chrome), ast=spec.get("ast"))
    capw_path = work / "capsw.json"
    if not capw_path.exists():
        C.die(f"{capw_path} missing: run align.py first")
    capw = json.loads(capw_path.read_text())
    C.warn_long_chunks([t for _, _, t, _ in capw])
    cy = spec["cap_cy"]
    capinfo = []
    for k, (a, b, t, ws) in enumerate(capw):
        _, _, _, paths = B.cap_words(f"{tmp}/cap{k}", t, [w for w, _ in ws], font, cy=cy)
        for (s, e, j) in karaoke_spans(ws, b):
            capinfo.append((s, e, paths[j]))

    segs = cfg["segs"]
    nseg = len(segs)
    inputs, fc, vin, ain = [], "", "", ""
    nframes = piece_frames(segs)
    for i, s in enumerate(segs):
        d = s["b"] - s["a"]
        inputs += ["-ss", f"{s['a']:.3f}", "-t", f"{d:.3f}", "-i", str(src)]
        fc += piece_filter(i, spec, speakers[i], nframes[i])
        vin += f"[l{i}]"
        af = C.audio_fades(i, i, d, nseg, cfg.get("fadein0"))
        fc += f"[{i}:a]{','.join(af) if af else 'anull'}[au{i}];"
        ain += f"[au{i}]"
    inputs += ["-i", f"{tmp}/ov.png"]
    ovi = nseg
    capi = []
    for (_, _, p) in capinfo:
        inputs += ["-i", p]
        capi.append(nseg + 1 + len(capi))
    fc += f"{vin}concat=n={nseg}:v=1:a=0[vc];{ain}concat=n={nseg}:v=0:a=1[ac]"
    pad = cfg.get("tail", 0.0)
    VC, AC = "vc", "ac"
    if pad > 0:
        fc += f";[vc]tpad=stop_mode=clone:stop_duration={pad}[vct];[ac]apad=pad_dur={pad}[act]"
        VC, AC = "vct", "act"
        a_, b_, p_ = capinfo[-1]
        capinfo[-1] = (a_, b_ + pad, p_)
    if args.speaker_only:
        so = str(work / "speaker.mp4")
        subprocess.run([ff, "-y", "-v", "error"] + inputs + ["-filter_complex", fc, "-map", f"[{VC}]", "-map", f"[{AC}]",
                        *X264, *AAC, "-movflags", "+faststart", so], check=True)
        print(so)
        return
    sol = cfg.get("solo") or {}
    cut = sol.get("cutaways")
    if cut:
        cpath = Path(cut).expanduser()
        if not cpath.is_absolute():
            cpath = work / cut
        style = sol.get("cutaway_bg", C.T.CUTAWAY)
        if cpath.is_file():
            # Alpha video (.mov from motion_kit/render_motion.mjs): zero PNG sequence bloat
            inputs += ["-i", str(cpath)]
            art, mask = len(capi) + nseg + 1, None
            wins_spec = sol.get("cutaway_windows")
            if wins_spec:
                wins = [(float(a), float(b)) for a, b in wins_spec]
            else:
                win_json = cpath.with_suffix(".windows.json")
                wins = [(float(a), float(b)) for a, b in json.loads(win_json.read_text())] if win_json.exists() else []
        else:
            if not (cpath / "f00000.png").exists():
                C.die(f"solo.cutaways: {cpath} missing (expected alpha .mov or {cpath}/f00000.png)")
            inputs += ["-framerate", str(FPS), "-start_number", "0", "-i", f"{cpath}/f%05d.png"]
            art, mask = len(capi) + nseg + 1, None
            wins = cutaway_windows(frames_on(cpath)) if style != "charcoal" else []
        if style == "behind":
            mdir = work / sol.get("cutaway_masks", "masks")
            if not (mdir / "f00000.png").exists():
                C.die(f"solo.cutaway_masks: {mdir}/f00000.png missing: run solo.py --speaker-only, then person_mask.swift")
            inputs += ["-framerate", str(FPS), "-start_number", "0", "-i", f"{mdir}/f%05d.png"]
            mask = art + 1
        try:
            frag, VC = cutaway_filter(VC, art, style, wins, mask)
        except ValueError as e:
            C.die(str(e))
        fc += frag
        if wins:
            print("cutaways", style, " ".join(f"{a:.2f}-{b:.2f}" for a, b in wins))
            for a, b, d in cutaway_pace_warnings(wins):
                print(f"WARN: cutaway {a:.2f}-{b:.2f}s is {d:.2f}s (target <= {CUTAWAY_MAX_S:.1f}s snappy beat)", file=sys.stderr)
    fc += f";[{VC}][{ovi}:v]overlay=0:0[o0]"
    last = "o0"
    for k, (a, b, _) in enumerate(capinfo):
        fc += f";[{last}][{capi[k]}:v]overlay=0:0:enable='gte(t,{a:.3f})*lt(t,{b:.3f})'[o{k + 1}]"
        last = f"o{k + 1}"

    if args.still is not None:
        still = f"{tmp}/still.png"
        subprocess.run([ff, "-y", "-v", "error"] + inputs + ["-filter_complex", fc, "-map", f"[{last}]", "-ss", args.still,
                        "-frames:v", "1", still, "-map", f"[{AC}]", "-t", "0.1", "-f", "null", "-"], check=True)
        bxy = spec["broll_xy"]
        bfr = sdir / "outputs" / "work" / "bfr" / f"f{round(float(args.still) * FPS):05d}.png"
        if bxy and bfr.exists():
            from PIL import Image
            im = Image.open(still).convert("RGBA")
            im.alpha_composite(Image.open(bfr).convert("RGBA"), tuple(bxy))
            im.convert("RGB").save(still)
        st = caption_state(capw, float(args.still))
        shown = " ".join(f"[{t}]" if c == RED_NAME else t for t, c in word_colors(capw[st[0]][2], st[1])) if st else "(none)"
        print(still, "caption:", shown, "| speaker:", speakers[0], "| panel", f"{W}x{spec['ph']}", "| card", bxy)
        return
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([ff, "-y", "-v", "error"] + inputs + ["-filter_complex", fc, "-map", f"[{last}]", "-map", f"[{AC}]",
                    *X264, *AAC, "-movflags", "+faststart", out], check=True)
    print(out, len(capw), "captions | set mix.broll_xy to", spec["broll_xy"])


if __name__ == "__main__":
    main()
