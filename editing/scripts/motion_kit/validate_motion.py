"""Validate motion_kit specs against Ship Sh*t Show safe zones and brand rules (stdlib only)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import template as T  # noqa: E402

MOTIFS = (
    "stat_counter",
    "bar_compare",
    "timeline",
    "pulse_nodes",
    "checklist",
    "split_vs",
    "helix",
    "shield",
    "curve",
    "calendar_stamp",
)
MODES = ("overlay", "cutaway")
SAFE_16x9 = (96, 96, 1824, 984)
AST_16x9 = T.AST_16x9
LOWER_16x9 = (0, 918, 1920, 1080)
SAFE_9x16 = (48, 400, 888, 1248)
CAP_9x16 = (48, 1120, 888, 1248)
AST_9x16 = (
    T.AST_9x16["cx"] - T.AST_9x16["size"] // 2,
    T.AST_9x16["cy"] - T.AST_9x16["size"] // 2,
    T.AST_9x16["cx"] + T.AST_9x16["size"] // 2,
    T.AST_9x16["cy"] + T.AST_9x16["size"] // 2,
)
CUTAWAY_MIN_S = T.CUTAWAY_PACE["min_s"]
CUTAWAY_MAX_S = T.CUTAWAY_PACE["max_s"]
REVEAL_MAX_S = T.CUTAWAY_PACE["reveal_max_s"]


def _intersects(a, b) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _inside(a, outer) -> bool:
    return a[0] >= outer[0] and a[1] >= outer[1] and a[2] <= outer[2] and a[3] <= outer[3]


def validate_spec(spec: dict, *, strict_pace: bool = False) -> list[str]:
    """Return validation error messages for a motion_kit spec; empty list means valid."""
    errs, _warns = audit_spec(spec, strict_pace=strict_pace)
    return errs


def audit_spec(spec: dict, *, strict_pace: bool = False) -> tuple[list[str], list[str]]:
    """Return (errors, warnings) for a motion_kit spec against vault brand/editing.md rules."""
    errs: list[str] = []
    warns: list[str] = []
    fmt = spec.get("format", "16x9")
    if fmt not in ("16x9", "9x16", "card"):
        errs.append(f"format must be 16x9, 9x16 or card, got {fmt!r}")
        return errs, warns
    if spec.get("cutaway_bg") == "blur" or spec.get("blur_sigma", 0) > 0:
        errs.append("blur cutaways are retired (9 Dec 2026 rule: BLUR_SIGMA = 0, use mode='cutaway' charcoal grid)")
    beats = spec.get("beats")
    if not isinstance(beats, list) or not beats:
        errs.append("beats must be a non-empty list")
        return errs, warns
    for i, bt in enumerate(beats):
        tag = f"beats[{i}]"
        if bt.get("kind") not in MOTIFS:
            errs.append(f"{tag}: unknown kind {bt.get('kind')!r} (use {', '.join(MOTIFS)})")
        mode = bt.get("mode", "overlay")
        if mode not in MODES:
            errs.append(f"{tag}: unknown mode {mode!r} (use {', '.join(MODES)})")
        a, b = bt.get("a"), bt.get("b")
        dur = None
        if not (isinstance(a, (int, float)) and isinstance(b, (int, float)) and 0 <= a < b):
            errs.append(f"{tag}: requires 0 <= a < b")
        else:
            dur = b - a
            if dur < 0.5:
                errs.append(f"{tag}: beat shorter than 0.5 s ({dur:.2f} s)")
            if mode == "cutaway":
                if dur > CUTAWAY_MAX_S + 1e-6:
                    msg = f"{tag}: cutaway duration {dur:.2f} s exceeds snappy max {CUTAWAY_MAX_S:.1f} s (9 Dec rule)"
                    (errs if strict_pace else warns).append(msg)
                elif dur < CUTAWAY_MIN_S - 1e-6:
                    msg = f"{tag}: cutaway duration {dur:.2f} s below snappy min {CUTAWAY_MIN_S:.1f} s"
                    (errs if strict_pace else warns).append(msg)
        reveal = bt.get("reveal")
        if isinstance(reveal, (int, float)) and reveal > REVEAL_MAX_S + 1e-6:
            errs.append(f"{tag}: reveal {reveal:.2f} s exceeds {REVEAL_MAX_S:.1f} s max")
        if "box" in bt:
            x, y, w, h = bt["box"]
            rect = (x, y, x + w, y + h)
            if fmt == "16x9":
                if not _inside(rect, SAFE_16x9):
                    errs.append(f"{tag}: box leaves 16:9 safe zone {SAFE_16x9}")
                if _intersects(rect, AST_16x9):
                    errs.append(f"{tag}: box overlaps 16:9 asterisk box {AST_16x9}")
                if _intersects(rect, LOWER_16x9):
                    errs.append(f"{tag}: box overlaps lower-third band")
            elif fmt == "9x16":
                if not _inside(rect, SAFE_9x16):
                    errs.append(f"{tag}: box leaves 9:16 graphics safe box {SAFE_9x16}")
                if _intersects(rect, AST_9x16):
                    errs.append(f"{tag}: box overlaps 9:16 red asterisk {AST_9x16}")
                if mode == "cutaway" and _intersects(rect, CAP_9x16):
                    errs.append(f"{tag}: cutaway box overlaps 9:16 karaoke caption band {CAP_9x16}")
    return errs, warns


def main(argv=None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    strict = "--strict" in args
    files = [a for a in args if not a.startswith("-")]
    if not files:
        print("usage: validate_motion.py [--strict] <beats.json>", file=sys.stderr)
        return 2
    spec = json.loads(Path(files[0]).read_text())
    errs, warns = audit_spec(spec, strict_pace=strict)
    for w in warns:
        print("WARN:", w)
    for e in errs:
        print("ERROR:", e)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
