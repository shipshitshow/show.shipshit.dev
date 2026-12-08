#!/usr/bin/env python3
"""Chapter-by-chapter runner for the 16:9 recap edit.

Cuts a recap one chapter at a time so each chapter can be reviewed and fixed on its own, instead of one
hand-written plan script per episode. Reads <episode>/chapters.json, writes one playable clip per chapter
to <episode>/out/chapters/, and joins the approved chapters into the full recap.

  run_chapters.py plan    <episode>                  validate chapters.json, print durations and status
  run_chapters.py chapter <episode> <n> [--force]    render chapter n (1-based) if its inputs changed
  run_chapters.py all     <episode> [--force]        render every chapter whose inputs changed
  run_chapters.py stitch  <episode> [--draft]        join the chapters with the pixel break, append the outro

A chapter may carry an optional "motion" list (b-roll, mascot, layout change, keyword pop); `plan` prints and
validates it without rendering. Chapters without it render exactly as before. See motion.py and the README.

<episode> is the episode folder (projects/<YYYY-MM-DD>_<YYMMDD>) or just its id (<YYMMDD>).
Common options: --height 720 (review copy, default) or 1080.

The rules (layout, audio, captions, music, transition, outro) live in the vault page brand/editing.md and
win over everything here; the numbers below are copied from it and `plan --vault <path>` warns when the
page no longer contains them. Run it on the Mac Studio. Details: editing/scripts/chapters/README.md.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import template as T  # noqa: E402  (the shared design template: music bed and loudness come from here)
import motion  # noqa: E402  (optional per-chapter motion layer: b-roll, mascot, layouts, keyword pops)
import workspace  # noqa: E402  (shared content-root and episode lookup)

VERSION = 5  # bump when the render recipe changes; it is part of every cache key

_LN = dict(kv.split("=") for kv in T.LOUDNORM.split(":"))  # "I=-14:TP=-1.5:LRA=11"

# --- Rules, from the vault page brand/editing.md (the page wins; see `plan --vault`) -----------------------
RULES = {
    "fps": 60,                      # review/final plate rate
    "min_cut_s": 0.5,               # no cuts under about 0.5 s
    "merge_cut_s": 2.0,             # merge cuts closer than 2 s
    "min_chapters": 3,              # chapters: at least three,
    "min_chapter_gap_s": 10.0,      # each at least 10 s apart (first one at 0:00)
    "highpass_hz": 80,              # cleanup: high-pass about 80 Hz; denoise only if needed
    "denoise": "afftdn=nr=6:nf=-75:tn=0",  # gentle denoise carried from 261111 (per chapter: "denoise": true)
    "voice_ref_lufs": -19.0,        # voice chain: the dialogue is first brought to this level, so the
    "voice_gain_limit_db": 20.0,    # compressor and the de-esser act the same on every recording
    "voice_comp_over_ref_db": 3.0,  # compressor threshold, dB above the reference level
    "voice_comp_ratio": 3,
    "voice_comp_attack_ms": 10,
    "voice_comp_release_ms": 150,
    "voice_comp_knee": 4,
    "voice_deess": 0.5,             # de-esser intensity (ffmpeg deesser, 0..1)
    # master and music bed: from the shared template (../template.py), never set here
    "lufs": float(_LN["I"]),        # master per chapter: two-pass loudnorm to T.LOUDNORM,
    "true_peak": float(_LN["TP"]),  # true peak at or below it
    "lra": float(_LN["LRA"]),
    "bed_db": T.MUSIC["db"],        # flat bed at this gain on the track, no ducking
    "bed_fade_in_s": T.MUSIC["fade_in"],  # fade-in (first chapter only: the bed is continuous after that)
    "bed_fade_out_s": T.MUSIC["fade_out"],  # fade-out (last chapter only: the outro has no bed)
    "cut_fade_s": 0.015,            # click guard on every audio cut
    "pixel_cut_s": 0.36,            # chapter change: the pixel break (transitions/pixel.py cut, chunks, right), centred on the join
    "outro_s": 12,                  # outro: last 10-12 s, right column empty for end-screen elements
    "loop_xfade_s": 2.5,            # crossfade that makes the 3-minute bed loop seamlessly
}
# Strings the vault page must still contain (checked by `plan --vault`).
VAULT_MARKERS = ["-14 LUFS", "-1.5 dBTP", "80 Hz", "-40 dB", "0.4 s", "2 s", "10 s", "pixel break", "build_outro.py"]
CAPTION_FIXES = [  # ASR name fixes from the vault page; every applied fix is logged
    (r"\bclou?d code\b", "Claude Code"), (r"\bclawed code\b", "Claude Code"), (r"\bclawed\b", "Claude"),
    (r"\bclaude code\b", "Claude Code"), (r"\bgrock\b", "Grok"), (r"\bphp\b", "PHP"),
    (r"\bcloudflare\b", "Cloudflare"), (r"\bship (?:sh[a-z*]*t|ship) show\b", "Ship Sh*t Show"),
]
SLUG = re.compile(r"[a-z0-9][a-z0-9-]*")


def die(msg: str) -> None:
    sys.exit(f"error: {msg}")


def find_bin(name: str) -> str:
    for cand in (os.environ.get(name.upper()), f"/opt/homebrew/opt/ffmpeg-full/bin/{name}"):
        if cand and os.path.exists(cand):
            return cand
    return shutil.which(name) or die(f"{name} not found (set ${name.upper()})")


FFMPEG, FFPROBE = find_bin("ffmpeg"), find_bin("ffprobe")


def run(cmd: list, **kw) -> subprocess.CompletedProcess:
    p = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if p.returncode:
        die(f"{Path(str(cmd[0])).name} failed ({p.returncode}):\n{p.stderr[-1500:]}")
    return p


def ffm(*args) -> subprocess.CompletedProcess:
    return run([FFMPEG, "-hide_banner", "-nostdin", "-y", "-v", "error", *args])


def probe(path, entries="format=duration") -> dict:
    return json.loads(run([FFPROBE, "-v", "error", "-of", "json", "-show_entries", entries, path]).stdout)


def duration(path) -> float:
    return float(probe(path)["format"]["duration"])


def stat_key(path) -> list:
    s = Path(path).stat()
    return [str(path), s.st_size, int(s.st_mtime)]


def digest(obj) -> str:
    return hashlib.sha256(json.dumps(obj, sort_keys=True, default=str).encode()).hexdigest()[:16]


def parse_t(v, what: str) -> float:
    """Seconds as a number, or 'MM:SS' / 'H:MM:SS(.fff)'."""
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return float(v)
    if isinstance(v, str) and re.fullmatch(r"(\d+:)?\d+:\d+(\.\d+)?", v):
        t = 0.0
        for part in v.split(":"):
            t = t * 60 + float(part)
        return t
    die(f"{what}: bad time {v!r} (use seconds or MM:SS)")


# --- project + chapters.json ------------------------------------------------------------------------------
class Project:
    def __init__(self, arg: str):
        p = Path(arg).expanduser()
        self.dir = p.resolve() if p.is_dir() else workspace.episode_dir(arg)
        cfg_path = self.dir / "chapters.json"
        if not cfg_path.exists():
            die(f"{cfg_path} not found (see editing/scripts/chapters/README.md)")
        self.cfg = json.loads(cfg_path.read_text())
        ep = self.dir / "episode.json"
        self.episode_id = json.loads(ep.read_text()).get("id") if ep.exists() else self.dir.name.split("_")[-1]
        src = self.cfg.get("source") or f"raw/{self.episode_id}.mp4"
        raw_src = (self.dir / src).resolve()
        use_graded = bool(self.cfg.get("source_graded", False))
        self.source = workspace.graded_source(raw_src, require_approved=not use_graded).resolve()
        self.out = self.dir / "out" / "chapters"
        self.work = self.out / ".work"
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.chapters = self._chapters()

    def _chapters(self) -> list[dict]:
        raw = self.cfg.get("chapters")
        if not isinstance(raw, list) or not raw:
            die("chapters.json needs a non-empty 'chapters' list")
        if not self.source.exists():
            die(f"source video not found: {self.source}")
        src_dur = duration(self.source)
        chapters, seen, recap_t = [], set(), 0.0
        for i, c in enumerate(raw, 1):
            name = f"chapter {i}"
            cid = c.get("id", "")
            if not SLUG.fullmatch(cid):
                self.errors.append(f"{name}: id {cid!r} must be lowercase letters, digits and hyphens")
            if cid in seen:
                self.errors.append(f"{name}: duplicate id {cid!r}")
            seen.add(cid)
            a, b = parse_t(c.get("start"), f"{name} start"), parse_t(c.get("end"), f"{name} end")
            if not 0 <= a < b <= src_dur:
                self.errors.append(f"{name} ({cid}): start/end {a}..{b} must satisfy 0 <= start < end <= {src_dur:.1f}")
                a, b = max(0, min(a, src_dur)), max(min(b, src_dur), min(a, src_dur))
            drops = sorted((parse_t(d[0], f"{name} drop"), parse_t(d[1], f"{name} drop")) for d in c.get("drop", []))
            segs, cur = [], a
            for da, db in drops:
                if not a <= da < db <= b or da < cur:
                    self.errors.append(f"{name} ({cid}): drop {da}..{db} must sit inside start..end and not overlap another drop")
                    continue
                if db - da < RULES["min_cut_s"]:
                    self.warnings.append(f"{name} ({cid}): drop {da}..{db} is under {RULES['min_cut_s']} s")
                if da > cur:
                    segs.append((cur, da))
                cur = db
            if cur < b:
                segs.append((cur, b))
            for k, (s0, e0) in enumerate(segs):
                inner = 0 < k < len(segs) - 1
                if inner and e0 - s0 < RULES["merge_cut_s"]:
                    self.warnings.append(f"{name} ({cid}): kept piece {s0:.1f}..{e0:.1f} is under {RULES['merge_cut_s']} s between two cuts (merge the cuts)")
            dur = sum(e - s for s, e in segs)
            items = []
            if c.get("motion") is not None and segs:
                items, errs, warns = motion.build(c["motion"], self._motion_ctx(segs))
                self.errors += [f"{name} ({cid}): {e}" for e in errs]
                self.warnings += [f"{name} ({cid}): {w}" for w in warns]
            chapters.append({
                "n": i, "id": cid, "title": c.get("title", cid), "notes": c.get("notes", ""),
                "approved": bool(c.get("approved", False)), "denoise": bool(c.get("denoise", False)),
                "asterisk": bool(c.get("asterisk", self.cfg.get("asterisk", True))),
                "matte_layout": str(c.get("matte_layout", self.cfg.get("matte_layout", "S"))),
                "start": a, "end": b, "segs": segs, "dur": dur, "recap_start": recap_t,
                "slug": f"{i:02d}-{cid}", "motion": items,
            })
            recap_t += dur
        if len(chapters) < RULES["min_chapters"]:
            self.warnings.append(f"only {len(chapters)} chapters; the page asks for at least {RULES['min_chapters']}")
        for ch in chapters:
            if ch["dur"] < RULES["min_chapter_gap_s"]:
                self.warnings.append(f"chapter {ch['n']} ({ch['id']}) is {ch['dur']:.1f}s, under the {RULES['min_chapter_gap_s']:.0f} s minimum between chapters")
        return chapters

    def _motion_ctx(self, segs) -> motion.Ctx:
        """What the motion parser needs: asset lookups (probed lazily), word timings, the layouts block."""
        words_path = self.cfg.get("words")
        cache: dict = {}

        def words() -> list:
            if "w" not in cache:
                wp = Path(words_path).expanduser()
                wp = wp if wp.is_absolute() else self.dir / wp
                cache["w"] = json.loads(wp.read_text()) if wp.exists() else []
            return cache["w"]

        def info(p: Path) -> dict:
            if str(p) not in cache:
                try:
                    cache[str(p)] = probe(p, "stream=width,height:format=duration")
                except SystemExit:
                    cache[str(p)] = {}
            return cache[str(p)]

        def size(p: Path):
            st = (info(p).get("streams") or [{}])[0]
            return (st["width"], st["height"]) if st.get("width") else None

        def dur(p: Path):
            if p.suffix.lower() in motion.IMAGE_EXT:
                return None
            d = info(p).get("format", {}).get("duration")
            return float(d) if d else None

        return motion.Ctx(segs=segs, base_dir=self.dir, layouts=self.cfg.get("layouts", {}),
                          words=words if words_path else None, asset_size=size, asset_dur=dur)

    def chapter(self, n: int) -> dict:
        if not 1 <= n <= len(self.chapters):
            die(f"chapter {n} out of range (1..{len(self.chapters)})")
        return self.chapters[n - 1]

    # outputs
    def clip(self, ch, h):
        return self.out / f"{ch['slug']}-{h}p.mp4"

    def srt(self, ch, h):
        return self.out / f"{ch['slug']}-{h}p.srt"

    def meta(self, ch, h):
        return self.work / f"{ch['slug']}-{h}p.json"


def assets() -> dict:
    root = workspace.ROOT / "_assets"
    scripts = Path(__file__).resolve().parents[1]
    repo = scripts.parents[1]
    a = {
        "music": root / T.MUSIC["track"],
        "outro_src": root / "outro" / "src" / "build_outro.py",
        "pixel": scripts / "transitions" / "pixel.py",
        "asterisk_svg": repo / "apps" / "app" / "public" / "brand" / T.asterisk_file("16x9"),
        "vmatte_src": scripts / "matte" / "vmatte.swift",
        "matte_post": scripts / "matte" / "matte_post.py",
    }
    for k, p in a.items():
        if not p.exists():
            die(f"asset missing: {k} -> {p}")
    return a


def render_asterisk_png(a: dict, work: Path, h: int) -> Path:
    """Rasterise the locked 16:9 white asterisk SVG master to a transparent PNG sized for height `h`."""
    size = motion._even((T.AST_16x9[2] - T.AST_16x9[0]) * h / motion.H)
    out = work / f"asterisk-16x9-{h}p.png"
    if out.exists():
        return out
    work.mkdir(parents=True, exist_ok=True)
    rsvg = shutil.which("rsvg-convert")
    if rsvg:
        run([rsvg, "-w", str(size), "-h", str(size), "-o", out, a["asterisk_svg"]])
        return out
    # Fallback: draw exact canonical six-arm asterisk geometry from wall.py (white master for 16:9)
    try:
        import numpy as np
        from PIL import Image
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "transitions"))
        import wall as W_wall
        mask = (W_wall.asterisk_mask(size) * 255.0 + 0.5).clip(0, 255).astype(np.uint8)
        rgba = np.zeros((size, size, 4), np.uint8)
        rgba[..., :3] = 255
        rgba[..., 3] = mask
        Image.fromarray(rgba, "RGBA").save(out)
        return out
    except ImportError:
        die("rendering the 16:9 white asterisk needs rsvg-convert or numpy+Pillow")


def build_chapter_matte(pr: Project, ch: dict, h: int, a: dict) -> Path:
    """Build (and cache) the Apple Vision host matte video for a chapter that uses behind-speaker animations."""
    pr.work.mkdir(parents=True, exist_ok=True)
    key = digest([stat_key(pr.source), ch["segs"], ch["matte_layout"], VERSION])
    matte_mp4 = pr.work / f"{ch['slug']}-matte-{key}.mp4"
    if matte_mp4.exists():
        return matte_mp4
    if sys.platform != "darwin":
        die("auto host matting (vmatte.swift) requires macOS with Apple Vision; supply an explicit 'matte' path")
    vmatte_bin = pr.work / "vmatte"
    if not vmatte_bin.exists():
        swiftc = shutil.which("swiftc") or die("swiftc not found (install Xcode Command Line Tools for vmatte)")
        run([swiftc, "-O", a["vmatte_src"], "-o", vmatte_bin])
    plate = pr.work / f"{ch['slug']}-matte-plate.mp4"
    a0 = ch["segs"][0][0]
    span = ch["segs"][-1][1] - a0
    parts, labels = motion.base_parts(ch["segs"], a0, motion.H, RULES["fps"])
    parts.append(motion.concat_part(labels, "v"))
    ffm("-ss", f"{a0:.4f}", "-t", f"{span:.4f}", "-i", pr.source, "-filter_complex", ";".join(parts), "-map", "[v]",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "-an", plate)
    raw_mask = pr.work / f"{ch['slug']}-vmatte.raw"
    run([vmatte_bin, plate, raw_mask])
    py = "/usr/local/bin/python3" if os.path.exists("/usr/local/bin/python3") else sys.executable
    post = subprocess.Popen([py, str(a["matte_post"]), str(raw_mask), ch["matte_layout"]], stdout=subprocess.PIPE)
    enc = subprocess.Popen(
        [FFMPEG, "-hide_banner", "-nostdin", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray",
         "-s", f"{motion.W}x{motion.H}", "-r", str(RULES["fps"]), "-i", "-",
         "-c:v", "ffv1", "-pix_fmt", "gray", str(matte_mp4)],
        stdin=post.stdout, stderr=subprocess.PIPE, text=True,
    )
    post.stdout.close()
    _, err = enc.communicate()
    if post.wait() or enc.returncode:
        matte_mp4.unlink(missing_ok=True)
        die(f"host matte build failed:\n{err[-1200:]}")
    plate.unlink(missing_ok=True)
    raw_mask.unlink(missing_ok=True)
    raw_mask.with_suffix(".raw.json").unlink(missing_ok=True)
    return matte_mp4


def make_opening(pr: Project, a: dict, first_clip: Path) -> tuple[Path, float, float]:
    """Template pixel opening (wall hold 0.2 s + 0.5 s pixel reveal, direction right) for the stitched recap."""
    o = T.OPEN
    out = pr.work / f"open-{digest([stat_key(first_clip), stat_key(a['pixel']), o, VERSION])}.mp4"
    if not out.exists():
        run([sys.executable, a["pixel"], "open", first_clip, "-o", out, "--segment-only",
             "--style", o["style"], "--hold", str(o["hold"]), "--dur", str(o["dur"]),
             "--seed", str(o["seed"]), "--direction", "right",
             "--mark" if o["mark"] else "--no-mark"])
    st = probe(out, "stream=nb_frames,r_frame_rate")["streams"][0]
    num, den = st["r_frame_rate"].split("/")
    fps = int(num) / int(den)
    total_n = int(st["nb_frames"])
    hold_n = int(round(o["hold"] * fps))
    return out, hold_n / fps, (total_n - hold_n) / fps


# --- keys: what makes a chapter clip stale ----------------------------------------------------------------
def video_key(pr: Project, ch, h) -> str:
    base = {"v": VERSION, "src": stat_key(pr.source), "segs": ch["segs"], "h": h, "fps": RULES["fps"],
            "asterisk": ch["asterisk"]}
    return digest(motion.key_payload(base, ch["motion"], stat_key))  # no motion: the payload is `base`


def audio_key(pr: Project, ch, h, a) -> str:
    keep = {k: RULES[k] for k in ("highpass_hz", "denoise", "voice_ref_lufs", "voice_gain_limit_db",
                                  "voice_comp_over_ref_db", "voice_comp_ratio", "voice_comp_attack_ms",
                                  "voice_comp_release_ms", "voice_comp_knee", "voice_deess", "lufs", "true_peak", "lra", "bed_db",
                                  "bed_fade_in_s", "bed_fade_out_s", "cut_fade_s", "loop_xfade_s")}
    return digest({"v": VERSION, "src": stat_key(pr.source), "segs": ch["segs"], "denoise": ch["denoise"],
                   "music": stat_key(a["music"]), "bed_at": round(ch["recap_start"], 3),
                   "last": ch["n"] == len(pr.chapters), "rules": keep})


def caption_key(pr: Project) -> str:
    return digest({"fixes": CAPTION_FIXES, "extra": pr.cfg.get("caption_fixes", {}), "model": os.environ.get("WHISPER_MODEL", "")})


def clip_state(pr: Project, ch, h, a) -> str:
    m = pr.meta(ch, h)
    if not (m.exists() and pr.clip(ch, h).exists() and pr.srt(ch, h).exists()):
        return "missing"
    try:
        have = json.loads(m.read_text()).get("keys")
    except ValueError:
        return "stale"
    want = {"video": video_key(pr, ch, h), "audio": audio_key(pr, ch, h, a), "captions": caption_key(pr)}
    return "current" if have == want else "stale"


# --- chapter render ---------------------------------------------------------------------------------------
def motion_graph(pr: Project, ch, h, a0: float, extra: list, a: dict) -> list:
    """Filter parts for a chapter with motion/asterisk; appends extra ffmpeg inputs (assets, mattes, pops) to `extra`."""
    pr.work.mkdir(parents=True, exist_ok=True)
    for j, it in enumerate(x for x in ch["motion"] if x.kind == "pop"):
        png = pr.work / f"{ch['slug']}-{h}p.pop{j}.png"
        try:
            motion.render_pop_png(it.text, it.color, it.size, h / motion.H, png)
        except ImportError:
            die("keyword pops draw their text with Pillow; run the runner with a Python that has it installed")
        it.asset = png
    auto_matte = None
    for it in ch["motion"]:
        if it.kind == "broll" and it.mode == "behind" and it.matte is None:
            if auto_matte is None:
                auto_matte = build_chapter_matte(pr, ch, h, a)
            it.matte = auto_matte
    ast_png = render_asterisk_png(a, pr.work, h) if ch["asterisk"] else None
    inputs, parts = motion.motion_parts(ch["segs"], a0, h, RULES["fps"], ch["motion"], asterisk=ast_png)
    for args in inputs:
        extra += args
    return parts


def render_video(pr: Project, ch, h, out: Path, a: dict) -> None:
    a0 = ch["segs"][0][0]
    span = ch["segs"][-1][1] - a0
    extra: list = []
    if ch["motion"] or ch["asterisk"]:
        parts = motion_graph(pr, ch, h, a0, extra, a)
    else:
        parts, labels = motion.base_parts(ch["segs"], a0, h, RULES["fps"])
        parts.append(motion.concat_part(labels, "v"))
    ffm("-ss", f"{a0:.4f}", "-t", f"{span:.4f}", "-i", pr.source, *extra, "-filter_complex", ";".join(parts), "-map", "[v]",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20" if h <= 720 else "16", "-profile:v", "high",
        "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-color_range", "tv", "-g", "120", "-an", "-movflags", "+faststart", out)


def voice_chain(measured_i: float) -> str:
    """Level to the reference, then compress, then de-ess. The level step comes first because ffmpeg's
    de-esser and the compressor threshold both depend on the absolute level of what they are given."""
    r = RULES
    lim = r["voice_gain_limit_db"]
    gain = max(-lim, min(lim, r["voice_ref_lufs"] - measured_i))
    thr = 10 ** ((r["voice_ref_lufs"] + r["voice_comp_over_ref_db"]) / 20)
    return (f"volume={gain:.2f}dB,acompressor=threshold={thr:.4f}:ratio={r['voice_comp_ratio']}:"
            f"attack={r['voice_comp_attack_ms']}:release={r['voice_comp_release_ms']}:knee={r['voice_comp_knee']}:"
            f"makeup=1,deesser=i={r['voice_deess']}")


def render_dialog(pr: Project, ch, out: Path) -> None:
    a0 = ch["segs"][0][0]
    span = ch["segs"][-1][1] - a0
    f, parts, labels = RULES["cut_fade_s"], [], []
    for k, (s, e) in enumerate(ch["segs"]):
        d = e - s
        parts.append(f"[0:a]atrim={s - a0:.4f}:{e - a0:.4f},asetpts=PTS-STARTPTS,aresample=48000,"
                     f"afade=t=in:d={f},afade=t=out:st={max(0, d - f):.4f}:d={f}[a{k}]")
        labels.append(f"[a{k}]")
    clean = f"highpass=f={RULES['highpass_hz']}:poles=2" + (f",{RULES['denoise']}" if ch["denoise"] else "")
    parts.append(f"{''.join(labels)}concat=n={len(labels)}:v=0:a=1,{clean},aformat=channel_layouts=stereo[a]")
    pcm = ("-c:a", "pcm_f32le", "-ar", "48000")
    raw = out.with_name(out.stem + ".clean.wav")
    ffm("-ss", f"{a0:.4f}", "-t", f"{span:.4f}", "-i", pr.source, "-filter_complex", ";".join(parts), "-map", "[a]",
        *pcm, raw)
    ffm("-i", raw, "-af", voice_chain(loudness(raw)["I"]), *pcm, out)
    raw.unlink()


def loudness(path, extra=()) -> dict:
    p = subprocess.run([FFMPEG, "-hide_banner", "-nostdin", *extra, "-i", str(path), "-af", "ebur128=peak=true",
                        "-f", "null", "-"], capture_output=True, text=True)
    s = p.stderr[p.stderr.rindex("Summary:"):]
    g = lambda k: float(re.search(k + r":\s+(-?[\d.]+)", s).group(1))  # noqa: E731
    return {"I": g("I"), "LRA": g("LRA"), "TP": g("Peak")}


def bed_loop(a, work: Path) -> tuple[Path, float, float]:
    """Seamless loop of the music bed (tail crossfaded onto the head). Returns (wav, period_s, integrated LUFS)."""
    x = RULES["loop_xfade_s"]
    dur = duration(a["music"])
    period = dur - x
    wav = work / f"bed-loop-{digest(stat_key(a['music']) + [x])}.wav"
    if not wav.exists():
        fc = (f"[0:a]asplit=3[a1][a2][a3];[a1]atrim=0:{x},asetpts=PTS-STARTPTS,afade=t=in:d={x}:curve=qsin[h];"
              f"[a2]atrim={period:.4f}:{dur:.4f},asetpts=PTS-STARTPTS,afade=t=out:d={x}:curve=qsin[t];"
              f"[h][t]amix=inputs=2:normalize=0:duration=longest[x];"
              f"[a3]atrim={x}:{period:.4f},asetpts=PTS-STARTPTS[b];[x][b]concat=n=2:v=0:a=1,"
              f"aformat=channel_layouts=stereo,aresample=48000[o]")
        ffm("-i", a["music"], "-filter_complex", fc, "-map", "[o]", "-c:a", "pcm_f32le", wav)
    meta = wav.with_suffix(".json")
    if not meta.exists():
        meta.write_text(json.dumps(loudness(wav)))
    return wav, period, json.loads(meta.read_text())["I"]


def mix_master(pr: Project, ch, a, dialog: Path, dur: float, out: Path) -> dict:
    """Flat bed under the voice (template: no ducking), then two-pass loudnorm to the master target. Returns the measured values."""
    wav, period, bed_i = bed_loop(a, pr.work)
    gain = RULES["bed_db"]
    off = ch["recap_start"]
    fade = RULES["bed_fade_in_s"] if ch["n"] == 1 else 0
    fade_out = min(RULES["bed_fade_out_s"], dur) if ch["n"] == len(pr.chapters) else 0
    bed = (f"[1:a]atrim={off:.4f}:{off + dur + 0.5:.4f},asetpts=PTS-STARTPTS,volume={gain:.2f}dB"
           + (f",afade=t=in:d={fade}" if fade else "")
           + (f",afade=t=out:st={dur - fade_out:.4f}:d={fade_out:.4f}" if fade_out else "") + "[bed]")
    fc = f"{bed};[0:a][bed]amix=inputs=2:normalize=0:duration=first,atrim=0:{dur:.4f}[m]"
    ins = ["-i", dialog, "-stream_loop", "-1", "-i", wav]
    pre = pr.work / f"{ch['slug']}-premix.wav"
    ffm(*ins, "-filter_complex", fc, "-map", "[m]", "-c:a", "pcm_f32le", "-ar", "48000", pre)
    ln = f"loudnorm=I={RULES['lufs']}:TP={RULES['true_peak']}:LRA={RULES['lra']}"
    p = subprocess.run([FFMPEG, "-hide_banner", "-nostdin", "-i", str(pre), "-af", f"{ln}:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True)
    m = json.loads(p.stderr[p.stderr.rindex("{"):p.stderr.rindex("}") + 1])
    second = (f"{ln}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
              f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true:print_format=summary,"
              f"alimiter=limit={10 ** ((RULES['true_peak'] - 0.3) / 20):.4f}:level=disabled")
    ffm("-i", pre, "-af", second, "-ar", "48000", "-c:a", "pcm_f32le", out)
    pre.unlink(missing_ok=True)
    return {"bed_gain_db": round(gain, 2), "bed_I": bed_i, "premaster": m}


def fix_srt(text: str, extra: dict, log: list) -> str:
    """Apply the ASR name fixes inside each cue's text (a name can span a line break); log every change."""
    rules = [(re.compile(p, re.I), r) for p, r in CAPTION_FIXES]
    rules += [(re.compile(r"\b" + r"\s+".join(map(re.escape, k.split())) + r"\b", re.I), v) for k, v in extra.items()]

    def one_rule(rep):
        def sub(m):
            if m.group(0) != rep:
                log.append(f"{m.group(0)} -> {rep}")
            return rep
        return sub

    blocks = []
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = block.split("\n")
        body = " ".join(x.strip() for x in lines[2:])
        for rx, rep in rules:
            body = rx.sub(one_rule(rep), body)
        blocks.append("\n".join(lines[:2] + [body]))
    return "\n\n".join(blocks) + "\n"


def render_captions(pr: Project, dialog: Path, out: Path) -> dict:
    model = Path(os.environ.get("WHISPER_MODEL", "~/.cache/whisper/ggml-small.en.bin")).expanduser()
    cli = shutil.which("whisper-cli") or die("whisper-cli not found")
    if not model.exists():
        die(f"whisper model not found: {model} (set $WHISPER_MODEL)")
    w16 = out.with_suffix(".16k.wav")
    ffm("-i", dialog, "-ac", "1", "-ar", "16000", w16)
    base = out.with_suffix("")
    run([cli, "-m", model, "-f", w16, "-osrt", "-of", base, "-ml", "42", "-sow", "-np"])
    w16.unlink(missing_ok=True)
    log: list = []
    out.write_text(fix_srt(out.read_text(), pr.cfg.get("caption_fixes", {}), log))
    return {"fixes": log, "cues": len(re.findall(r"-->", out.read_text()))}


def build_chapter(pr: Project, ch, h, a, force: bool) -> str:
    st = clip_state(pr, ch, h, a)
    if st == "current" and not force:
        return "skipped (inputs unchanged)"
    pr.out.mkdir(parents=True, exist_ok=True)
    pr.work.mkdir(parents=True, exist_ok=True)
    slug = f"{ch['slug']}-{h}p"
    old = {}
    if pr.meta(ch, h).exists():
        old = json.loads(pr.meta(ch, h).read_text())
    want = {"video": video_key(pr, ch, h), "audio": audio_key(pr, ch, h, a), "captions": caption_key(pr)}
    vid, dlg, mas = pr.work / f"{slug}.video.mp4", pr.work / f"{slug}.dialog.wav", pr.work / f"{slug}.master.wav"
    ran = []
    if force or old.get("keys", {}).get("video") != want["video"] or not vid.exists():
        render_video(pr, ch, h, vid, a)
        ran.append("video")
    dur = duration(vid)
    if force or old.get("keys", {}).get("audio") != want["audio"] or not mas.exists():
        render_dialog(pr, ch, dlg)
        mix = mix_master(pr, ch, a, dlg, dur, mas)
        ran.append("audio")
    else:
        mix = old.get("mix", {})
    if force or old.get("keys", {}).get("audio") != want["audio"] or old.get("keys", {}).get("captions") != want["captions"] or not pr.srt(ch, h).exists():
        if not dlg.exists():
            render_dialog(pr, ch, dlg)
        caps = render_captions(pr, dlg, pr.srt(ch, h))
        ran.append("captions")
    else:
        caps = old.get("captions", {})
    clip = pr.clip(ch, h)
    ffm("-i", vid, "-i", mas, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", f"{dur:.4f}",
        "-movflags", "+faststart", clip)
    final = loudness(clip)
    meta = {"keys": want, "duration_s": round(dur, 3), "loudness": final, "mix": mix, "captions": caps,
            "size_mb": round(clip.stat().st_size / 1e6, 1), "stages": ran, "segs": ch["segs"]}
    pr.meta(ch, h).write_text(json.dumps(meta, indent=1))
    flags = []
    if final["TP"] > RULES["true_peak"] + 0.5:
        flags.append(f"true peak {final['TP']} dBTP is above {RULES['true_peak']}")
    if abs(final["I"] - RULES["lufs"]) > 0.8:
        flags.append(f"loudness {final['I']} LUFS is off the {RULES['lufs']} target")
    if meta["size_mb"] > 90:
        flags.append("over 90 MB: too big to post to the thread")
    return (f"rendered [{', '.join(ran)}] {dur:.1f}s {final['I']} LUFS {final['TP']} dBTP {meta['size_mb']} MB -> {clip}"
            + (f"  FLAGS: {'; '.join(flags)}" if flags else ""))


# --- stitch -----------------------------------------------------------------------------------------------
def srt_shift(text: str, off: float) -> list[tuple[float, float, str]]:
    cues = []
    for block in re.split(r"\n\s*\n", text.strip()):
        lines = block.strip().split("\n")
        m = re.match(r"(\d+):(\d+):(\d+)[,.](\d+) --> (\d+):(\d+):(\d+)[,.](\d+)", lines[1] if len(lines) > 1 else "")
        if not m:
            continue
        g = [int(x) for x in m.groups()]
        cues.append((g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000 + off, g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000 + off, "\n".join(lines[2:])))
    return cues


def fmt_t(t: float) -> str:
    ms = round(t * 1000)
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def build_outro(pr: Project, h, a) -> Path | None:
    cfg = pr.cfg.get("outro")
    if not cfg:
        return None
    src = (pr.dir / cfg["src"]).resolve() if cfg.get("src") else pr.source
    ss, dur = parse_t(cfg["ss"], "outro ss"), float(cfg.get("dur", RULES["outro_s"]))
    out = pr.work / f"outro-{h}p-{digest([stat_key(src), ss, dur, stat_key(a['outro_src']), VERSION])}.mp4"
    if not out.exists():
        pr.work.mkdir(parents=True, exist_ok=True)
        run([sys.executable, a["outro_src"], "--src", src, "--ss", ss, "--dur", dur, "--out", out, "--height", h])
    return out


def assert_final_resolution(path: Path) -> tuple[int, int]:
    """Vault 3 Dec 2026 rule: finals are always 1920x1080; 720p is for review only and never delivered."""
    st = probe(path, "stream=width,height")["streams"][0]
    w, h = int(st["width"]), int(st["height"])
    if (w, h) != (1920, 1080):
        die(f"final export {path.name} is {w}x{h}, expected 1920x1080 (vault rule: 720p is for review only)")
    return w, h


def stitch(pr: Project, h, draft: bool, no_outro: bool, use_open: bool = True, final: bool = False) -> None:
    if final and h != 1080:
        die("--final requires --height 1080 (vault 3 Dec 2026 rule: finals are always 1920x1080)")
    a = assets()
    chs = pr.chapters
    pending = [c for c in chs if not c["approved"]]
    if pending and not draft:
        die("not every chapter is approved (" + ", ".join(f"{c['n']}:{c['id']}" for c in pending) +
            "). Set \"approved\": true in chapters.json after review, or use --draft for a review copy.")
    for c in chs:
        st = clip_state(pr, c, h, a)
        if st != "current":
            die(f"chapter {c['n']} ({c['id']}) clip is {st}: run `chapter {c['n']}` first")
    outro = None if no_outro else build_outro(pr, h, a)
    if not outro and not no_outro:
        print("note: no 'outro' in chapters.json, so the recap has no outro (add {\"ss\": <goodbye start>, \"dur\": 12})")
    clips = [pr.clip(c, h) for c in chs] + ([outro] if outro else [])
    durs = [duration(p) for p in clips]
    n_st = len(chs) - 1
    cut_t = [sum(durs[:k + 1]) for k in range(n_st)]
    segs = [pixel_cut(pr, a, clips[k], clips[k + 1]) for k in range(n_st)]
    open_seg, hold_s, reveal_s = make_opening(pr, a, clips[0]) if use_open else (None, 0.0, 0.0)
    ins: list = []
    for p in clips + [s for s, _ in segs]:
        ins += ["-i", p]
    if open_seg:
        open_idx = len(clips) + len(segs)
        ins += ["-i", open_seg]
        bed_wav, _, _ = bed_loop(a, pr.work)
        bed_idx = open_idx + 1
        ins += ["-i", bed_wav]
    fc = []
    for k in range(len(clips)):
        fc.append(f"[{k}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a{k}]")
    fc.append(f"{''.join(f'[{k}:v][a{k}]' for k in range(len(clips)))}concat=n={len(clips)}:v=1:a=1[cv][ca]")
    # each pixel segment is opaque and replaces the frames around its join: the last head_s of the outgoing
    # chapter and the first frames of the next. Audio is untouched (no whoosh, the template has no SFX).
    cur = "[cv]"
    for k, (t, (_, head_s)) in enumerate(zip(cut_t, segs)):
        si = len(clips) + k
        # whole frames: after fps the time base is 1/fps, and a rounded seconds value can land a frame early
        f0 = round((t - head_s) * RULES["fps"])
        fc.append(f"[{si}:v]fps={RULES['fps']},setsar=1,setpts=PTS-STARTPTS+{f0}[s{k}]")
        fc.append(f"{cur}[s{k}]overlay=eof_action=pass[o{k}]")
        cur = f"[o{k}]"
    if open_seg:
        # Template pixel opening: wallpaper hold + pixel break replaces the first reveal_s of picture;
        # voice delays by hold_s while the -40 dB bed plays from 0 s under the plate.
        fc.append(f"{cur}trim=start={reveal_s:.4f},setpts=PTS-STARTPTS,fps={RULES['fps']},setsar=1,format=yuv420p[body]")
        fc.append(f"[{open_idx}:v]fps={RULES['fps']},setsar=1,format=yuv420p[op]")
        fc.append("[op][body]concat=n=2:v=1:a=0[v]")
        hold_ms = int(round(hold_s * 1000))
        fc.append(f"[ca]adelay={hold_ms}|{hold_ms}[cad]")
        fc.append(f"[{bed_idx}:a]atrim=0:{hold_s + 0.05:.4f},asetpts=PTS-STARTPTS,aresample=48000,"
                  f"aformat=sample_fmts=fltp:channel_layouts=stereo,volume={RULES['bed_db']:.2f}dB,"
                  f"afade=t=in:d={min(RULES['bed_fade_in_s'], hold_s):.4f}[openbed]")
        fc.append(f"[cad][openbed]amix=inputs=2:duration=first:weights='1 1':normalize=0:dropout_transition=0,"
                  f"alimiter=limit={10 ** ((RULES['true_peak'] - 0.3) / 20):.4f}:level=disabled[a]")
    else:
        fc.append(f"{cur}format=yuv420p[v]")
        fc.append(f"[ca]alimiter=limit={10 ** ((RULES['true_peak'] - 0.3) / 20):.4f}:level=disabled[a]")
    if final:
        out = pr.dir / "final" / f"recap-{h}p.mp4"
    else:
        out = pr.dir / "out" / f"recap{'-draft' if draft else ''}-{h}p.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    ffm(*ins, "-filter_complex", ";".join(fc), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium",
        "-crf", "20" if h <= 720 else "16", "-profile:v", "high", "-pix_fmt", "yuv420p", "-colorspace", "bt709",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-r", str(RULES["fps"]),
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out)
    if final:
        assert_final_resolution(out)
    cues, off = [], hold_s
    for c in chs:
        cues += srt_shift(pr.srt(c, h).read_text(), off)
        off += duration(pr.clip(c, h))
    srt = out.with_suffix(".srt")
    srt.write_text("\n".join(f"{i}\n{fmt_t(s)} --> {fmt_t(e)}\n{t}\n" for i, (s, e, t) in enumerate(cues, 1)))
    v = probe(out, "stream=codec_name,width,height,r_frame_rate,sample_aspect_ratio,display_aspect_ratio,pix_fmt")
    loud = loudness(out)
    expect = sum(durs) + hold_s
    got = duration(out)
    ch_starts = [0.0 if k == 0 else round(sum(durs[:k]) + hold_s, 3) for k in range(len(chs))]
    report = {"out": str(out), "srt": str(srt), "duration_s": round(got, 3), "expected_s": round(expect, 3),
              "size_mb": round(out.stat().st_size / 1e6, 1), "streams": v["streams"], "loudness": loud,
              "opening_hold_s": round(hold_s, 3), "chapter_starts_s": ch_starts,
              "outro": str(outro) if outro else None, "draft": draft, "final": final,
              "approved": [c["id"] for c in chs if c["approved"]]}
    (pr.work / f"stitch-{h}p.json").write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1))
    if abs(got - expect) > 0.1:
        print(f"WARNING: duration {got:.2f}s differs from the sum of the clips {expect:.2f}s")
    if report["size_mb"] > 90 and not final:
        print("WARNING: over 90 MB, too big to post to the thread")
    print("not checked: caption sync of the joined SRT (cues are shifted by clip length, not re-transcribed), and nobody has listened.")


def pixel_cut(pr: Project, a, clip_a: Path, clip_b: Path) -> tuple[Path, float]:
    """The pixel break between two chapter clips (video only, centred on the join), cached by its inputs.
    Returns (segment, head_s): the segment starts head_s before the join."""
    dur = RULES["pixel_cut_s"]
    out = pr.work / f"pixcut-{digest([stat_key(clip_a), stat_key(clip_b), stat_key(a['pixel']), dur, VERSION])}.mp4"
    if not out.exists():
        subprocess.run([sys.executable, str(a["pixel"]), "cut", str(clip_a), str(clip_b), "-o", str(out), "--style", "chunks",
                        "--dur", str(dur), "--direction", "right", "--segment-only"], check=True)
    # pixel.py takes the frame count and rate from clip A and puts the join after n // 2 frames
    st = probe(out, "stream=nb_frames,r_frame_rate")["streams"][0]
    num, den = st["r_frame_rate"].split("/")
    return out, (int(st["nb_frames"]) // 2) * int(den) / int(num)


# --- commands ---------------------------------------------------------------------------------------------
def cmd_plan(pr: Project, h, vault) -> int:
    a = assets()
    print(f"episode  {pr.dir}\nsource   {pr.source} ({duration(pr.source):.1f}s)\nheight   {h}p\n")
    print(f"{'#':>2}  {'id':<22} {'source range':<19} {'cuts':>4} {'len':>7} {'recap at':>9}  {'clip':<8} approved")
    for c in pr.chapters:
        print(f"{c['n']:>2}  {c['id']:<22} {fmt_clock(c['start'])}-{fmt_clock(c['end'])}  {len(c['segs']) - 1:>4} "
              f"{c['dur']:>6.1f}s {fmt_clock(c['recap_start']):>9}  {clip_state(pr, c, h, a):<8} {'yes' if c['approved'] else 'no'}")
    print(f"\ntotal recap before the outro: {fmt_clock(sum(c['dur'] for c in pr.chapters))}")
    for c in pr.chapters:
        if c["motion"]:
            print(f"\nmotion, chapter {c['n']} ({c['id']}), {len(c['motion'])} item(s); times are m:ss.ss, chapter time starts at 0:00.00")
            for row in motion.describe(c["motion"]):
                print("  " + row)
    if vault:
        text = Path(vault).expanduser().read_text()
        missing = [m for m in VAULT_MARKERS if m not in text]
        pr.warnings += [f"vault page no longer contains {m!r}: re-check the RULES in run_chapters.py" for m in missing]
        print(f"vault check: {len(VAULT_MARKERS) - len(missing)}/{len(VAULT_MARKERS)} rule markers found in {vault}")
    else:
        print("vault check: skipped (pass --vault <path to brand/editing.md> to compare the rule numbers)")
    for w in pr.warnings:
        print("warning:", w)
    for e in pr.errors:
        print("ERROR:", e)
    return 1 if pr.errors else 0


def fmt_clock(t: float) -> str:
    t = round(t, 1)
    return f"{int(t // 3600)}:{int(t // 60 % 60):02d}:{t % 60:04.1f}" if t >= 3600 else f"{int(t // 60)}:{t % 60:04.1f}"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("plan", "chapter", "all", "stitch"):
        sp = sub.add_parser(name)
        sp.add_argument("episode")
        if name == "chapter":
            sp.add_argument("n", type=int)
        sp.add_argument("--height", type=int, default=720, choices=(720, 1080))
        if name in ("chapter", "all"):
            sp.add_argument("--force", action="store_true", help="re-render even when the inputs are unchanged")
        if name == "plan":
            sp.add_argument("--vault", help="path to the vault page brand/editing.md, to check the rule numbers")
        if name == "stitch":
            sp.add_argument("--draft", action="store_true", help="join unapproved chapters into a review copy")
            sp.add_argument("--no-outro", action="store_true")
            sp.add_argument("--no-open", action="store_true", help="skip the template pixel opening")
            sp.add_argument("--final", action="store_true", help="write 1920x1080 final to final/ (refuses 720p)")
    args = ap.parse_args()
    pr = Project(args.episode)
    if args.cmd == "plan":
        sys.exit(cmd_plan(pr, args.height, args.vault))
    if pr.errors:
        for e in pr.errors:
            print("ERROR:", e)
        die("chapters.json has errors; run `plan`")
    a = assets()
    if args.cmd in ("chapter", "all"):
        todo = [pr.chapter(args.n)] if args.cmd == "chapter" else pr.chapters
        for c in todo:
            print(f"chapter {c['n']} ({c['id']}): {build_chapter(pr, c, args.height, a, args.force)}", flush=True)
    else:
        stitch(pr, args.height, args.draft, args.no_outro, use_open=not args.no_open, final=args.final)


if __name__ == "__main__":
    main()
