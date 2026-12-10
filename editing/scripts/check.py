#!/usr/bin/env python3
"""Unified automated quality gate for Ship Sh*t Show Shorts (9:16) and Recaps (16:9).

Encodes the vault rules (brand/editing.md + editing/scripts/template.py) in executable checks:
  - Motion specs: cutaway pace (1.5-3.0 s, reveal <= 0.5 s), zero blur, safe zones, asterisk & caption keepouts
  - Live DOM check (Playwright): rendered bounding boxes, mobile font floor (>= 28 px), WCAG AA contrast, 0 JS errors
  - Captions: <= 3 words per chunk, no trailing sentence full stops/ellipses (preserves filenames/model numbers)
  - Host matte overlap: <= 15% visible motion pixels occluded by Apple Vision host matte
  - Video & audio: 1080p final (or 720p --review), SAR 1:1, DAR 9:16/16:9, 0 decode errors,
                   -14.0 +/- 1.0 LUFS, true peak <= -1.5 dBFS, stereo L-R mono balance (Shorts)
  - Existing gates: optional cutaudit, privacy sweep, and package check folded into one report.

Usage:
  check.py [--motion beats.json] [--short short.json] [--video file.mp4]
           [--format 9x16|16x9] [--review] [--strict-pace] [--no-dom]
           [--motion-mov anim.mov --matte matte.mp4]
           [--cutaudit] [--json report.json]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))
sys.path.insert(0, str(SCRIPTS / "motion_kit"))
import template as T  # noqa: E402
import validate_motion as VM  # noqa: E402

_LN = dict(kv.split("=") for kv in T.LOUDNORM.split(":"))
TARGET_LUFS = float(_LN["I"])
TARGET_TP = float(T.TP_MAX)
LUFS_TOL = 1.0
MAX_MATTE_OVERLAP_PCT = 15.0
SHORT_MIN_S = 45.0
SHORT_MAX_S = 90.0

# Trailing period/ellipsis check: allow filenames/model numbers (e.g. CLAUDE.md, 4.6)
_TRAILING_DOT_RE = re.compile(r"(?:\.{2,}|(?<![0-9])\.)$")
_KEEP_DOT_RE = re.compile(r"[A-Za-z0-9_]+\.[A-Za-z0-9_]+")


def find_bin(name: str) -> str:
    for cand in (os.environ.get(name.upper()), f"/opt/homebrew/opt/ffmpeg-full/bin/{name}"):
        if cand and os.path.exists(cand):
            return cand
    found = shutil.which(name)
    if not found:
        raise FileNotFoundError(f"{name} not found on PATH")
    return found


def make_result(name: str, status: str, detail: str, rule: str = "") -> dict:
    assert status in ("PASS", "WARN", "FAIL")
    return {"name": name, "status": status, "detail": detail, "rule": rule}


# ---- Pure / stdlib checks (unit-tested in CI without ffmpeg or Chrome) ---------------------------------


def check_template_rules() -> list[dict]:
    """Assert shared template.py still honors the locked 9 Dec 2026 rules."""
    out: list[dict] = []
    if T.CUTAWAY == "charcoal" and T.BLUR_SIGMA == 0 and T.BEHIND_BLUR_SIGMA == 0:
        out.append(make_result("template.cutaway_zero_blur", "PASS",
                               f"CUTAWAY={T.CUTAWAY}, BLUR_SIGMA={T.BLUR_SIGMA}, BEHIND_BLUR_SIGMA={T.BEHIND_BLUR_SIGMA}",
                               "brand/editing.md (9 Dec 2026)"))
    else:
        out.append(make_result("template.cutaway_zero_blur", "FAIL",
                               f"expected charcoal + 0 blur, got CUTAWAY={T.CUTAWAY} BLUR_SIGMA={T.BLUR_SIGMA}",
                               "brand/editing.md (9 Dec 2026)"))
    return out


def check_caption_chunks(chunks: list) -> list[dict]:
    """Check caption chunks against <= 3 words/chunk and no trailing sentence full stops (19 Nov 2026).

    Accepts both align.py list format ([a, b, text, [[word, start], ...]]) and dict format ({t, w: [...]}).
    """
    over_words: list[str] = []
    trailing_dots: list[str] = []
    for i, ch in enumerate(chunks):
        if isinstance(ch, dict):
            text = ch.get("t", "")
            words = ch.get("w") or []
        elif isinstance(ch, (list, tuple)) and len(ch) >= 4:
            text = ch[2]
            words = ch[3] or []
        else:
            continue
        if len(words) > T.CAP_MAX_WORDS:
            over_words.append(f"chunk[{i}] has {len(words)} words ({text!r})")
        for item in words:
            tok = str(item[0] if isinstance(item, (list, tuple)) else item).strip()
            if not tok:
                continue
            if _TRAILING_DOT_RE.search(tok) and not _KEEP_DOT_RE.fullmatch(tok):
                trailing_dots.append(f"chunk[{i}] {tok!r}")
    out = [
        make_result(
            "captions.max_words",
            "FAIL" if over_words else "PASS",
            "; ".join(over_words[:5]) if over_words else f"{len(chunks)} chunks <= {T.CAP_MAX_WORDS} words",
            "brand/editing.md (Shared template: Captions)",
        ),
        make_result(
            "captions.no_trailing_stops",
            "FAIL" if trailing_dots else "PASS",
            "; ".join(trailing_dots[:5]) if trailing_dots else f"{len(chunks)} chunks clean of sentence full stops",
            "brand/editing.md (Captions: Full stops, 19 Nov 2026)",
        ),
    ]
    return out


def check_short_config(cfg: dict) -> list[dict]:
    """Validate short.json against current vault editing rules."""
    out: list[dict] = []
    sol = cfg.get("solo") or {}
    bg = sol.get("cutaway_bg", T.CUTAWAY)
    if bg == "blur":
        out.append(make_result(
            "short.cutaway_bg",
            "WARN",
            "short.json sets legacy cutaway_bg='blur' (retired 9 Dec 2026; use 'charcoal')",
            "brand/editing.md (9 Dec 2026)",
        ))
    else:
        out.append(make_result(
            "short.cutaway_bg",
            "PASS",
            f"cutaway_bg={bg!r}",
            "brand/editing.md (9 Dec 2026)",
        ))
    segs = cfg.get("segs") or []
    dur = sum(max(0.0, float(s["b"]) - float(s["a"])) for s in segs) + float(cfg.get("tail", 0.7))
    if SHORT_MIN_S <= dur <= SHORT_MAX_S:
        out.append(make_result("short.duration", "PASS", f"{dur:.1f} s (within {SHORT_MIN_S:.0f}-{SHORT_MAX_S:.0f} s)",
                               "brand/editing.md (Shorts: 45-90 s)"))
    else:
        out.append(make_result("short.duration", "WARN", f"{dur:.1f} s (target {SHORT_MIN_S:.0f}-{SHORT_MAX_S:.0f} s)",
                               "brand/editing.md (Shorts: 45-90 s)"))
    return out


def check_motion_spec_dict(spec: dict, *, strict_pace: bool = False) -> list[dict]:
    """Run static schema/pace/safe-zone checks on a motion_kit spec dict."""
    errs, warns = VM.audit_spec(spec, strict_pace=strict_pace)
    out: list[dict] = []
    if errs:
        out.append(make_result("motion.spec", "FAIL", " | ".join(errs), "brand/editing.md (Motion design)"))
    elif warns:
        out.append(make_result("motion.spec", "WARN", " | ".join(warns), "brand/editing.md (9 Dec cutaway pace)"))
    else:
        out.append(make_result("motion.spec", "PASS", f"{len(spec.get('beats', []))} beats valid ({spec.get('format', '16x9')})",
                               "brand/editing.md (Motion design)"))
    return out


def evaluate_media_metrics(metrics: dict, *, fmt: str, review: bool = False) -> list[dict]:
    """Pure evaluation of probed media/audio metrics against vault specs."""
    out: list[dict] = []
    expected_dim = {
        ("9x16", False): (1080, 1920),
        ("9x16", True): (720, 1280),
        ("16x9", False): (1920, 1080),
        ("16x9", True): (1280, 720),
    }[(fmt, review)]
    expected_dar = "9:16" if fmt == "9x16" else "16:9"

    w, h = int(metrics["width"]), int(metrics["height"])
    if (w, h) == expected_dim:
        out.append(make_result("media.resolution", "PASS", f"{w}x{h}", "brand/editing.md (Finals always 1080p)"))
    else:
        out.append(make_result("media.resolution", "FAIL", f"{w}x{h}, expected {expected_dim[0]}x{expected_dim[1]}",
                               "brand/editing.md (Finals always 1080p)"))

    sar = metrics.get("sar") or "1:1"
    dar = metrics.get("dar") or expected_dar
    if sar in ("1:1", "0:1") and dar == expected_dar:
        out.append(make_result("media.aspect", "PASS", f"SAR {sar}, DAR {dar}", "brand/editing.md (Technical)"))
    else:
        out.append(make_result("media.aspect", "FAIL", f"SAR {sar} / DAR {dar} (expected 1:1 / {expected_dar})",
                               "brand/editing.md (Technical)"))

    dec = metrics.get("decode_errors") or "none"
    out.append(make_result("media.decode", "PASS" if dec == "none" else "FAIL",
                           "0 decode errors" if dec == "none" else dec[:180], "brand/editing.md (Full render checks)"))

    if "lufs" in metrics and metrics["lufs"] is not None:
        lufs = float(metrics["lufs"])
        ok_lufs = abs(lufs - TARGET_LUFS) <= LUFS_TOL
        out.append(make_result("audio.loudness", "PASS" if ok_lufs else "FAIL",
                               f"{lufs:.1f} LUFS (target {TARGET_LUFS:.1f} +/- {LUFS_TOL:.1f})",
                               "brand/editing.md (Shared template: Loudness)"))
    if "tp_dbfs" in metrics and metrics["tp_dbfs"] is not None:
        tp = float(metrics["tp_dbfs"])
        ok_tp = tp <= TARGET_TP + 0.05
        out.append(make_result("audio.true_peak", "PASS" if ok_tp else "FAIL",
                               f"{tp:.1f} dBFS (ceiling <= {TARGET_TP:.1f} dBTP)",
                               "brand/editing.md (Shared template: Loudness)"))
    if fmt == "9x16" and "side_db" in metrics and metrics["side_db"] is not None:
        side = float(metrics["side_db"])
        out.append(make_result("audio.mono_balance", "PASS" if side <= -40.0 else "WARN",
                               f"L-R side {side:.1f} dB (dual-mono target <= -40 dB)",
                               "editing/scripts/shorts/mix.py"))
    return out


# ---- Runtime checks (Playwright, FFmpeg, Matte pixel overlap) ------------------------------------------


def run_dom_check(spec_path: Path, *, fonts_dir: Path | None = None) -> list[dict]:
    """Run Playwright live DOM audit via motion_kit/check_motion.mjs."""
    node = shutil.which("node")
    if not node:
        return [make_result("motion.dom", "WARN", "node not found; skipped live DOM check")]
    cmd = [node, str(SCRIPTS / "motion_kit" / "check_motion.mjs"), "--spec", str(spec_path)]
    if fonts_dir:
        cmd += ["--fonts-dir", str(fonts_dir)]
    p = subprocess.run(cmd, capture_output=True, text=True)
    try:
        rep = json.loads(p.stdout)
    except ValueError:
        return [make_result("motion.dom", "FAIL", (p.stderr or p.stdout).strip()[:300] or f"exit {p.returncode}")]
    status = rep.get("status", "FAIL")
    parts = [f"{rep.get('beatsChecked', 0)} beats, {rep.get('textElementsChecked', 0)} text nodes, WCAG {rep.get('contrast', '?')}"]
    if rep.get("errors"):
        parts.append("ERRORS: " + " | ".join(rep["errors"][:4]))
    if rep.get("warnings"):
        parts.append("WARNS: " + " | ".join(rep["warnings"][:4]))
    return [make_result("motion.dom", status, " · ".join(parts), "Playwright DOM/safe-zone/WCAG/font-floor")]


def probe_media(video_path: Path, *, check_side: bool = False) -> dict:
    ff = find_bin("ffmpeg")
    fp = find_bin("ffprobe")
    pr = json.loads(subprocess.run(
        [fp, "-v", "error", "-show_entries",
         "format=duration,size:stream=codec_type,width,height,r_frame_rate,sample_aspect_ratio,display_aspect_ratio",
         "-of", "json", str(video_path)],
        capture_output=True, text=True, check=True,
    ).stdout)
    vs = [s for s in pr["streams"] if s["codec_type"] == "video"][0]
    eb = subprocess.run([ff, "-hide_banner", "-nostats", "-i", str(video_path), "-vn",
                         "-af", "ebur128=peak=true", "-f", "null", "-"],
                        capture_output=True, text=True).stderr
    summary = eb.split("Summary")[-1]
    lufs_m = re.findall(r"I:\s+(-?[\d.]+) LUFS", summary)
    tp_m = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", summary)
    dec = subprocess.run([ff, "-hide_banner", "-v", "error", "-i", str(video_path), "-f", "null", "-"],
                         capture_output=True, text=True).stderr.strip() or "none"
    side_db = None
    if check_side:
        sd = subprocess.run([ff, "-hide_banner", "-i", str(video_path), "-vn",
                             "-af", "pan=mono|c0=0.5*c0-0.5*c1,volumedetect", "-f", "null", "-"],
                            capture_output=True, text=True).stderr
        ms = re.search(r"mean_volume:\s+(-?[\d.]+) dB", sd)
        side_db = float(ms.group(1)) if ms else -99.0
    return {
        "width": int(vs["width"]),
        "height": int(vs["height"]),
        "sar": vs.get("sample_aspect_ratio"),
        "dar": vs.get("display_aspect_ratio"),
        "fps": vs.get("r_frame_rate"),
        "duration": float(pr["format"]["duration"]),
        "size_mb": round(int(pr["format"]["size"]) / (1024 * 1024), 2),
        "lufs": float(lufs_m[0]) if lufs_m else None,
        "tp_dbfs": float(tp_m[0]) if tp_m else None,
        "side_db": side_db,
        "decode_errors": dec,
    }


def check_matte_overlap(motion_mov: Path, matte_video: Path, sample_times: list[float]) -> list[dict]:
    """Measure % of visible motion pixels covered by the Apple Vision host matte (<= 15% rule)."""
    try:
        import numpy as np  # type: ignore
    except ImportError:
        return [make_result("motion.matte_overlap", "WARN", "numpy unavailable; skipped matte overlap check")]
    ff = find_bin("ffmpeg")
    fp = find_bin("ffprobe")
    pr = json.loads(subprocess.run(
        [fp, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", str(motion_mov)],
        capture_output=True, text=True, check=True,
    ).stdout)
    w, h = int(pr["streams"][0]["width"]), int(pr["streams"][0]["height"])
    worst_pct = 0.0
    worst_t = 0.0
    for t in sample_times:
        raw_m = subprocess.run(
            [ff, "-v", "error", "-ss", f"{t:.3f}", "-i", str(motion_mov), "-frames:v", "1",
             "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
            capture_output=True, check=True,
        ).stdout
        raw_k = subprocess.run(
            [ff, "-v", "error", "-ss", f"{t:.3f}", "-i", str(matte_video), "-frames:v", "1",
             "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
            capture_output=True, check=True,
        ).stdout
        if len(raw_m) != w * h * 4 or len(raw_k) != w * h:
            continue
        alpha = np.frombuffer(raw_m, dtype=np.uint8).reshape(h, w, 4)[:, :, 3] > 128
        vis = int(alpha.sum())
        if vis == 0 or (vis / (w * h)) > 0.95:
            continue  # skip blank frames and full-frame charcoal cutaways
        mask = np.frombuffer(raw_k, dtype=np.uint8).reshape(h, w) > 128
        pct = float((alpha & mask).sum()) / vis * 100.0
        if pct > worst_pct:
            worst_pct, worst_t = pct, t
    ok = worst_pct <= MAX_MATTE_OVERLAP_PCT
    return [make_result(
        "motion.matte_overlap",
        "PASS" if ok else "FAIL",
        f"max host occlusion {worst_pct:.1f}% at t={worst_t:.2f}s (limit <= {MAX_MATTE_OVERLAP_PCT:.0f}%)",
        "brand/editing.md (Visible zones only, 12 Nov)",
    )]


def summarize(results: list[dict]) -> dict:
    fails = sum(1 for r in results if r["status"] == "FAIL")
    warns = sum(1 for r in results if r["status"] == "WARN")
    passes = sum(1 for r in results if r["status"] == "PASS")
    overall = "FAIL" if fails else ("WARN" if warns else "PASS")
    return {"status": overall, "pass": passes, "warn": warns, "fail": fails, "checks": results}


def format_report(rep: dict) -> str:
    lines = [f"CHECK {rep['status']}  (pass={rep['pass']} warn={rep['warn']} fail={rep['fail']})"]
    for c in rep["checks"]:
        lines.append(f"  [{c['status']:4s}] {c['name']}: {c['detail']}")
    return "\n".join(lines)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Unified Ship Sh*t Show editing quality gate.")
    ap.add_argument("--motion", type=Path, help="motion_kit beats.json spec to validate & DOM-check")
    ap.add_argument("--short", type=Path, help="short.json config (also checks sibling capsw.json if present)")
    ap.add_argument("--video", type=Path, help="rendered MP4/MOV to probe (resolution, SAR/DAR, decode, LUFS, TP)")
    ap.add_argument("--format", dest="fmt", choices=("9x16", "16x9"), default="9x16", help="expected video format")
    ap.add_argument("--review", action="store_true", help="expect 720p review size instead of 1080p final")
    ap.add_argument("--strict-pace", action="store_true", help="fail (not warn) when cutaways leave 1.5-3.0 s pace")
    ap.add_argument("--no-dom", action="store_true", help="skip live Playwright DOM check on --motion")
    ap.add_argument("--fonts-dir", type=Path, help="override fonts directory for DOM check")
    ap.add_argument("--motion-mov", type=Path, help="rendered alpha motion MOV for host-matte overlap check")
    ap.add_argument("--matte", type=Path, help="Apple Vision host matte video for overlap check")
    ap.add_argument("--cutaudit", action="store_true", help="also run cutaudit/audit.py on --short")
    ap.add_argument("--json", dest="json_out", type=Path, help="write structured JSON report to this path")
    args = ap.parse_args(argv)

    results: list[dict] = check_template_rules()

    if args.motion:
        spec = json.loads(args.motion.read_text())
        results.extend(check_motion_spec_dict(spec, strict_pace=args.strict_pace))
        if not args.no_dom:
            results.extend(run_dom_check(args.motion, fonts_dir=args.fonts_dir))

    if args.short:
        cfg = json.loads(args.short.read_text())
        results.extend(check_short_config(cfg))
        for cand in (
            args.short.parent / "outputs" / "work" / "tmp_v3c" / "capsw.json",
            args.short.parent / "outputs" / "work" / "capsw.json",
        ):
            if cand.is_file():
                results.extend(check_caption_chunks(json.loads(cand.read_text())))
                break
        if args.cutaudit:
            audit_py = SCRIPTS / "cutaudit" / "audit.py"
            ep_dir = args.short.parents[3] if len(args.short.parents) >= 4 else args.short.parent
            raw_src = ep_dir / cfg["source"] if cfg.get("source") else None
            tr_cands = [
                args.short.parent / "outputs" / "work" / "cut_wh.json",
                args.short.parent / "outputs" / "work" / "tmp_v3c" / "cut_wh.json",
            ]
            tr_path = next((p for p in tr_cands if p.is_file()), None)
            if audit_py.is_file() and tr_path and raw_src and raw_src.is_file():
                out_dir = args.short.parent / "outputs" / "work" / "cutaudit"
                p = subprocess.run(
                    [sys.executable, str(audit_py), "--format", "short", "--clip-time",
                     "--png", "none", "--out", str(out_dir), "--overwrite",
                     str(args.short), str(tr_path), str(raw_src)],
                    capture_output=True, text=True,
                )
                st = "PASS" if p.returncode == 0 else "WARN"
                tail = (p.stdout or p.stderr).strip().splitlines()
                results.append(make_result("audio.cutaudit", st, tail[-1] if tail else f"exit {p.returncode}",
                                           "editing/scripts/cutaudit"))
            elif audit_py.is_file():
                results.append(make_result("audio.cutaudit", "WARN",
                                           "cut_wh.json or source media missing; skipped cutaudit",
                                           "editing/scripts/cutaudit"))

    if args.video:
        m = probe_media(args.video, check_side=(args.fmt == "9x16"))
        results.extend(evaluate_media_metrics(m, fmt=args.fmt, review=args.review))

    if args.motion_mov and args.matte:
        win_path = args.motion_mov.with_suffix(".windows.json")
        times = [1.0]
        if win_path.is_file():
            wins = json.loads(win_path.read_text())
            times = [round((a + b) / 2, 2) for a, b in wins] or [1.0]
        # Only sample non-cutaway overlay windows (where alpha is not full-frame 100% opaque)
        results.extend(check_matte_overlap(args.motion_mov, args.matte, times))

    rep = summarize(results)
    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(rep, indent=2) + "\n")
    print(format_report(rep))
    return 1 if rep["status"] == "FAIL" else 0


if __name__ == "__main__":
    sys.exit(main())
