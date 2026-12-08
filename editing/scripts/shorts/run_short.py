#!/usr/bin/env python3
"""Single-command Shorts runner: align -> solo -> mix -> finalize -> cutaudit -> resolution check.

Runs the full locked 9:16 pipeline (vault brand/editing.md, 2 Dec 2026) from one command so batching
5 Shorts after a livestream is fast and uniform. Still respects every human gate: never uploads,
and `--still T` stops after writing a preview frame.

Usage:
  run_short.py <slug> --episode <dir|YYMMDD> [--still T] [--no-open] [--graded]
               [--skip-align] [--skip-audit] [--dry-run] [--force]
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parent
sys.path.insert(0, str(HERE))
sys.path.insert(1, str(SCRIPTS))
import common as C  # noqa: E402
import workspace  # noqa: E402


def resolve_episode(arg: str) -> Path:
    p = Path(arg).expanduser()
    return p.resolve() if p.is_dir() else workspace.episode_dir(arg)


def python_bin() -> str:
    """Prefer the Studio Python that has Pillow + numpy when available."""
    cand = os.environ.get("STUDIO_PYTHON", "/usr/local/bin/python3")
    return cand if os.path.exists(cand) else sys.executable


def plan_steps(slug: str, ep: Path, *, still: str | None = None, no_open: bool = False,
               graded: bool = False, skip_align: bool = False, skip_audit: bool = False,
               force: bool = False, py: str | None = None) -> list[tuple[str, list[str]]]:
    """Pure step planner: returns [(name, argv), ...] for unit testing and --dry-run."""
    py = py or python_bin()
    short_dir = ep / "out" / "shorts" / slug
    work = C.default_work(short_dir)
    steps: list[tuple[str, list[str]]] = []
    if not skip_align and (force or not (work / "capsw.json").exists()):
        steps.append(("align", [py, str(HERE / "align.py"), slug, "--episode", str(ep)]))
    solo_cmd = [py, str(HERE / "solo.py"), slug, "--episode", str(ep)]
    if graded:
        solo_cmd.append("--graded")
    if still is not None:
        solo_cmd += ["--still", str(still)]
        steps.append(("solo-still", solo_cmd))
        return steps
    steps.append(("solo", solo_cmd))
    mix_cmd = [py, str(HERE / "mix.py"), slug, "--episode", str(ep)]
    if no_open:
        mix_cmd.append("--no-open")
    steps.append(("mix", mix_cmd))
    fin_in = short_dir / "outputs" / "work" / "video-mixed.mp4"
    fin_out = short_dir / "final" / "video.mp4"
    fin_cmd = [py, str(HERE / "finalize.py"), slug, "--episode", str(ep), "--in", str(fin_in), "--out", str(fin_out)]
    steps.append(("finalize", fin_cmd))
    if not skip_audit:
        audit_script = SCRIPTS / "cutaudit" / "audit.py"
        if audit_script.exists():
            steps.append(("cutaudit", [py, str(audit_script), "--short", str(short_dir / "short.json")]))
    return steps


def verify_short_export(path: Path, ffprobe: str | None = None) -> dict:
    """Probe the final Short export and assert 1080x1920, SAR 1:1, DAR 9:16."""
    fp = ffprobe or C.find_bin("ffprobe")
    r = subprocess.run(
        [fp, "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height,sample_aspect_ratio,display_aspect_ratio,r_frame_rate:format=duration",
         "-of", "json", str(path)],
        capture_output=True, text=True, check=True,
    )
    j = json.loads(r.stdout)
    st = j["streams"][0]
    w, h = int(st["width"]), int(st["height"])
    if (w, h) != C.CANVAS:
        C.die(f"{path.name} is {w}x{h}, expected {C.CANVAS[0]}x{C.CANVAS[1]}")
    sar = st.get("sample_aspect_ratio")
    if sar and sar not in ("1:1", "0:1"):
        C.die(f"{path.name} SAR is {sar}, expected 1:1")
    return {"width": w, "height": h, "sar": sar, "dar": st.get("display_aspect_ratio"),
            "duration_s": round(float(j["format"]["duration"]), 2)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug")
    ap.add_argument("--episode", required=True)
    ap.add_argument("--still", metavar="T", help="stop after solo.py --still T preview frame")
    ap.add_argument("--no-open", action="store_true")
    ap.add_argument("--graded", action="store_true")
    ap.add_argument("--skip-align", action="store_true")
    ap.add_argument("--skip-audit", action="store_true")
    ap.add_argument("--force", action="store_true", help="re-run align and overwrite existing final/video.mp4")
    ap.add_argument("--dry-run", action="store_true", help="print planned commands without executing")
    args = ap.parse_args(argv)

    ep = resolve_episode(args.episode)
    short_dir = ep / "out" / "shorts" / args.slug
    final_mp4 = short_dir / "final" / "video.mp4"
    steps = plan_steps(
        args.slug, ep,
        still=args.still, no_open=args.no_open, graded=args.graded,
        skip_align=args.skip_align, skip_audit=args.skip_audit, force=args.force,
    )
    if args.dry_run:
        for name, cmd in steps:
            print(f"[{name}] {' '.join(cmd)}")
        return 0
    if args.force and final_mp4.exists() and args.still is None:
        final_mp4.unlink()
    for name, cmd in steps:
        print(f"==> {name}", flush=True)
        subprocess.run(cmd, check=True)
    if args.still is None and final_mp4.exists():
        info = verify_short_export(final_mp4)
        print("verified:", json.dumps(info))
    return 0


if __name__ == "__main__":
    sys.exit(main())
