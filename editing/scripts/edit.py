#!/usr/bin/env python3
"""Unified Ship Sh*t Show editing CLI for Shorts (9:16) and Recaps (16:9).

One consistent, repeatable workflow backed by our existing tested scripts (workspace, motion_kit,
shorts, chapters, transitions, matte, render/dual, cutaudit, check) with zero external video-framework
dependencies. Guidelines from vault/brand/editing.md and template.py are enforced directly by the CLI.

Subcommands:
  edit.py init    <YYMMDD> [--raw FILE]
  edit.py motion  <validate|check|render> <spec.json> [options]
  edit.py short   <slug> --episode <dir|YYMMDD> [options]
  edit.py recap   <plan|chapter|all|stitch|motion|dual> ...
  edit.py check   [check.py options]
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))
import check as CK  # noqa: E402
import workspace  # noqa: E402


def python_bin() -> str:
    """Prefer the Studio Python (has Pillow + numpy) when available."""
    cand = os.environ.get("STUDIO_PYTHON", "/usr/local/bin/python3")
    return cand if os.path.exists(cand) else sys.executable


def node_bin() -> str:
    return shutil.which("node") or "node"


def resolve_episode(arg: str) -> Path:
    p = Path(arg).expanduser()
    return p.resolve() if p.is_dir() else workspace.episode_dir(arg)


def _run(cmd: list[str], *, dry_run: bool = False) -> None:
    print("+", " ".join(str(c) for c in cmd))
    if dry_run:
        return
    r = subprocess.run([str(c) for c in cmd])
    if r.returncode != 0:
        sys.exit(r.returncode)


# ---- Pure step planners (unit-tested in CI without running renders) ------------------------------------


def plan_motion_render(
    spec: Path,
    *,
    out: Path | None = None,
    png_dir: Path | None = None,
    codec: str = "prores",
    fps: int | None = None,
    workers: int = 4,
    windows: Path | None = None,
    fonts_dir: Path | None = None,
    skip_check: bool = False,
    strict_pace: bool = False,
    py: str | None = None,
    node: str | None = None,
) -> list[tuple[str, list[str]]]:
    py = py or python_bin()
    node = node or node_bin()
    steps: list[tuple[str, list[str]]] = []
    if not skip_check:
        ck_cmd = [py, str(SCRIPTS / "check.py"), "--motion", str(spec)]
        if strict_pace:
            ck_cmd.append("--strict-pace")
        if fonts_dir:
            ck_cmd += ["--fonts-dir", str(fonts_dir)]
        steps.append(("check-motion", ck_cmd))
    r_cmd = [node, str(SCRIPTS / "motion_kit" / "render_motion.mjs"), "--spec", str(spec),
             "--codec", codec, "--workers", str(workers)]
    if out:
        r_cmd += ["--out", str(out)]
    if png_dir:
        r_cmd += ["--png-dir", str(png_dir)]
    if fps:
        r_cmd += ["--fps", str(fps)]
    if windows:
        r_cmd += ["--windows", str(windows)]
    if fonts_dir:
        r_cmd += ["--fonts-dir", str(fonts_dir)]
    steps.append(("render-motion", r_cmd))
    return steps


def plan_short_pipeline(
    slug: str,
    ep: Path,
    *,
    cutaways: Path | None = None,
    cards: Path | None = None,
    workers: int = 4,
    no_open: bool = False,
    graded: bool = False,
    skip_align: bool = False,
    skip_check: bool = False,
    strict_pace: bool = False,
    force: bool = False,
    py: str | None = None,
    node: str | None = None,
    ffmpeg: str | None = None,
) -> list[tuple[str, list[str]]]:
    py = py or python_bin()
    node = node or node_bin()
    ff = ffmpeg or (CK.find_bin("ffmpeg") if shutil.which("ffmpeg") or os.path.exists("/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg") else "ffmpeg")
    short_dir = ep / "out" / "shorts" / slug
    work = short_dir / "outputs" / "work"
    solo_work = work / "tmp_v3c"
    short_json = short_dir / "short.json"
    final_mp4 = short_dir / "final" / "video.mp4"
    review_mp4 = ep / "work" / "_review" / f"{slug}-720p.mp4"
    cfg = {}
    if short_json.is_file():
        import json as _json
        cfg = _json.loads(short_json.read_text())

    steps: list[tuple[str, list[str]]] = []

    # Auto-discover cutaways.json / cards.json inside the short folder if not passed explicitly
    if cutaways is None and (short_dir / "cutaways.json").is_file():
        cutaways = short_dir / "cutaways.json"
    if cards is None and (short_dir / "cards.json").is_file():
        cards = short_dir / "cards.json"

    if cutaways:
        cut_target = (cfg.get("solo") or {}).get("cutaways", "bfr-full")
        if str(cut_target).endswith(".mov"):
            cp = Path(cut_target)
            cut_out = cp if cp.is_absolute() else solo_work / cp
            steps.extend(plan_motion_render(
                cutaways, out=cut_out, codec="prores", fps=30, workers=workers,
                skip_check=skip_check, strict_pace=strict_pace, py=py, node=node,
            ))
        else:
            cp = Path(cut_target)
            cut_dir = cp if cp.is_absolute() else solo_work / cp
            steps.extend(plan_motion_render(
                cutaways, png_dir=cut_dir, fps=30, workers=workers,
                skip_check=skip_check, strict_pace=strict_pace, py=py, node=node,
            ))
    if cards:
        broll_file = (cfg.get("mix") or {}).get("broll_file")
        if broll_file and str(broll_file).endswith(".mov"):
            bp = Path(broll_file)
            card_out = bp if bp.is_absolute() else work / bp
            steps.extend(plan_motion_render(
                cards, out=card_out, codec="prores", fps=30, workers=workers,
                skip_check=skip_check, strict_pace=strict_pace, py=py, node=node,
            ))
        else:
            steps.extend(plan_motion_render(
                cards, png_dir=work / "bfr", fps=30, workers=workers,
                skip_check=skip_check, strict_pace=strict_pace, py=py, node=node,
            ))

    if not skip_align and (force or not (solo_work / "capsw.json").exists()):
        steps.append(("align", [py, str(SCRIPTS / "shorts" / "align.py"), slug, "--episode", str(ep)]))

    solo_cmd = [py, str(SCRIPTS / "shorts" / "solo.py"), slug, "--episode", str(ep)]
    if graded:
        solo_cmd.append("--graded")
    steps.append(("solo", solo_cmd))

    mix_cmd = [py, str(SCRIPTS / "shorts" / "mix.py"), slug, "--episode", str(ep)]
    if no_open:
        mix_cmd.append("--no-open")
    steps.append(("mix", mix_cmd))

    steps.append(("finalize", [
        py, str(SCRIPTS / "shorts" / "finalize.py"), slug, "--episode", str(ep),
        "--in", str(work / "video-mixed.mp4"), "--out", str(final_mp4),
    ]))

    steps.append(("review-720p", [
        ff, "-hide_banner", "-v", "error", "-y", "-i", str(final_mp4),
        "-vf", "scale=720:1280:flags=lanczos,setsar=1",
        "-c:v", "libx264", "-crf", "20", "-preset", "fast", "-pix_fmt", "yuv420p",
        "-c:a", "copy", "-movflags", "+faststart", str(review_mp4),
    ]))

    if not skip_check:
        ck = [
            py, str(SCRIPTS / "check.py"),
            "--short", str(short_json),
            "--video", str(final_mp4),
            "--format", "9x16",
            "--cutaudit",
            "--json", str(work / "check-report.json"),
        ]
        steps.append(("check-short", ck))
    return steps


def plan_recap_command(
    action: str,
    rest: list[str],
    *,
    py: str | None = None,
    node: str | None = None,
) -> list[tuple[str, list[str]]]:
    py = py or python_bin()
    node = node or node_bin()
    if action in ("plan", "chapter", "all", "stitch"):
        return [(f"recap-{action}", [py, str(SCRIPTS / "chapters" / "run_chapters.py"), action, *rest])]
    if action == "dual":
        return [("recap-dual", [py, str(SCRIPTS / "render" / "dual.py"), *rest])]
    if action == "motion":
        ap = argparse.ArgumentParser(prog="edit.py recap motion")
        ap.add_argument("spec", type=Path)
        ap.add_argument("--out", type=Path, required=True)
        ap.add_argument("--codec", default="prores", choices=("prores", "qtrle", "webm", "mp4"))
        ap.add_argument("--fps", type=int, default=60)
        ap.add_argument("--workers", type=int, default=4)
        ap.add_argument("--skip-check", action="store_true")
        ap.add_argument("--strict-pace", action="store_true")
        ns = ap.parse_args(rest)
        return plan_motion_render(
            ns.spec,
            out=ns.out,
            codec=ns.codec,
            fps=ns.fps,
            workers=ns.workers,
            skip_check=ns.skip_check,
            strict_pace=ns.strict_pace,
            py=py,
            node=node,
        )
    raise ValueError(f"unknown recap action {action!r}")


# ---- CLI entry points ----------------------------------------------------------------------------------


def cmd_init(args: argparse.Namespace) -> int:
    ep = workspace.episode_dir(args.episode, create=True)
    for sub in ("raw", "final", "work", "out", "prompts"):
        (ep / sub).mkdir(parents=True, exist_ok=True)
    (ep / "work" / "_review").mkdir(parents=True, exist_ok=True)
    ep_json = ep / "episode.json"
    if not ep_json.exists():
        ep_json.write_text(f'{{\n  "episode_id": "{args.episode}",\n  "folder": "{ep.name}"\n}}\n')
    proj_md = ep / "project.md"
    if not proj_md.exists():
        proj_md.write_text(f"# Episode {args.episode}\n\n- Raw: `raw/{args.episode}.mp4`\n- Finals: `final/` (1080p only)\n- Review proxies: `work/_review/` (720p)\n")
    if args.raw:
        raw_src = Path(args.raw).expanduser().resolve()
        dst = ep / "raw" / f"{args.episode}{raw_src.suffix}"
        if not dst.exists():
            dst.symlink_to(raw_src)
    print(f"initialized episode folder: {ep}")
    return 0


def cmd_motion(args: argparse.Namespace) -> int:
    if args.action == "validate":
        ck_argv = ["--motion", str(args.spec), "--no-dom"]
        if args.strict_pace:
            ck_argv.append("--strict-pace")
        return CK.main(ck_argv)
    if args.action == "check":
        ck_argv = ["--motion", str(args.spec)]
        if args.strict_pace:
            ck_argv.append("--strict-pace")
        if args.fonts_dir:
            ck_argv += ["--fonts-dir", str(args.fonts_dir)]
        if args.json_out:
            ck_argv += ["--json", str(args.json_out)]
        return CK.main(ck_argv)
    if args.action == "render":
        if not args.out and not args.png_dir:
            sys.exit("error: motion render requires --out or --png-dir")
        steps = plan_motion_render(
            args.spec,
            out=args.out,
            png_dir=args.png_dir,
            codec=args.codec,
            fps=args.fps,
            workers=args.workers,
            windows=args.windows,
            fonts_dir=args.fonts_dir,
            skip_check=args.skip_check,
            strict_pace=args.strict_pace,
        )
        for _name, cmd in steps:
            _run(cmd, dry_run=args.dry_run)
        return 0
    return 2


def cmd_short(args: argparse.Namespace) -> int:
    ep = resolve_episode(args.episode)
    (ep / "work" / "_review").mkdir(parents=True, exist_ok=True)
    steps = plan_short_pipeline(
        args.slug,
        ep,
        cutaways=args.cutaways,
        cards=args.cards,
        workers=args.workers,
        no_open=args.no_open,
        graded=args.graded,
        skip_align=args.skip_align,
        skip_check=args.skip_check,
        strict_pace=args.strict_pace,
        force=args.force,
    )
    for name, cmd in steps:
        print(f"\n==> [{name}]")
        _run(cmd, dry_run=args.dry_run)
    return 0


def cmd_recap(args: argparse.Namespace) -> int:
    steps = plan_recap_command(args.action, args.rest)
    for name, cmd in steps:
        print(f"\n==> [{name}]")
        _run(cmd, dry_run=args.dry_run)
    return 0


def main(argv=None) -> int:
    raw_argv = list(sys.argv[1:] if argv is None else argv)
    # Pass-through subcommands keep all leading --flags intact for downstream parsers
    if raw_argv and raw_argv[0] == "check":
        py = python_bin()
        if Path(py).resolve() != Path(sys.executable).resolve():
            return subprocess.run([py, str(SCRIPTS / "check.py"), *raw_argv[1:]]).returncode
        return CK.main(raw_argv[1:])
    if len(raw_argv) >= 2 and raw_argv[0] == "recap" and raw_argv[1] in ("plan", "chapter", "all", "stitch", "motion", "dual"):
        dry = "--dry-run" in raw_argv[2:]
        rest = [a for a in raw_argv[2:] if a != "--dry-run"]
        steps = plan_recap_command(raw_argv[1], rest)
        for name, cmd in steps:
            print(f"\n==> [{name}]")
            _run(cmd, dry_run=dry)
        return 0

    ap = argparse.ArgumentParser(prog="edit.py", description="Unified Ship Sh*t Show editing CLI.")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_init = sub.add_parser("init", help="Initialize canonical episode folder (raw, final, work, out, prompts)")
    p_init.add_argument("episode", help="Episode id <YYMMDD>, e.g. 261215")
    p_init.add_argument("--raw", help="Path to raw recording to symlink into raw/<YYMMDD>.mp4")

    p_mot = sub.add_parser("motion", help="Validate, DOM-check, or render motion_kit specs")
    p_mot.add_argument("action", choices=("validate", "check", "render"))
    p_mot.add_argument("spec", type=Path)
    p_mot.add_argument("--out", type=Path)
    p_mot.add_argument("--png-dir", type=Path)
    p_mot.add_argument("--codec", default="prores", choices=("prores", "qtrle", "webm", "mp4"))
    p_mot.add_argument("--fps", type=int)
    p_mot.add_argument("--workers", type=int, default=4)
    p_mot.add_argument("--windows", type=Path)
    p_mot.add_argument("--fonts-dir", type=Path)
    p_mot.add_argument("--json", dest="json_out", type=Path)
    p_mot.add_argument("--skip-check", action="store_true")
    p_mot.add_argument("--strict-pace", action="store_true")
    p_mot.add_argument("--dry-run", action="store_true")

    p_sh = sub.add_parser("short", help="Run full locked 9:16 Short pipeline + 720p review + check gate")
    p_sh.add_argument("slug", help="Short slug under <ep>/out/shorts/<slug>")
    p_sh.add_argument("--episode", required=True, help="Episode directory or <YYMMDD>")
    p_sh.add_argument("--cutaways", type=Path, help="Optional 9x16 cutaway beats.json spec")
    p_sh.add_argument("--cards", type=Path, help="Optional lower-card beats.json spec")
    p_sh.add_argument("--workers", type=int, default=4)
    p_sh.add_argument("--no-open", action="store_true")
    p_sh.add_argument("--graded", action="store_true")
    p_sh.add_argument("--skip-align", action="store_true")
    p_sh.add_argument("--skip-check", action="store_true")
    p_sh.add_argument("--strict-pace", action="store_true")
    p_sh.add_argument("--force", action="store_true")
    p_sh.add_argument("--dry-run", action="store_true")

    p_rc = sub.add_parser("recap", help="Run 16:9 Recap chapters, behind-host motion, or dual render")
    p_rc.add_argument("action", choices=("plan", "chapter", "all", "stitch", "motion", "dual"))
    p_rc.add_argument("--dry-run", action="store_true")
    p_rc.add_argument("rest", nargs=argparse.REMAINDER)

    p_ck = sub.add_parser("check", help="Run unified automated editing check gate")
    p_ck.add_argument("rest", nargs=argparse.REMAINDER)

    args = ap.parse_args(argv)
    if args.cmd == "init":
        return cmd_init(args)
    if args.cmd == "motion":
        return cmd_motion(args)
    if args.cmd == "short":
        return cmd_short(args)
    if args.cmd == "recap":
        return cmd_recap(args)
    if args.cmd == "check":
        return CK.main(args.rest)
    return 2


if __name__ == "__main__":
    sys.exit(main())
