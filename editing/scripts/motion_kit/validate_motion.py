"""Validate motion_kit specs against Ship Sh*t Show safe zones and brand rules (stdlib only)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import template as T  # noqa: E402

MOTIFS = ("stat_counter", "bar_compare", "timeline", "pulse_nodes", "checklist", "split_vs")
SAFE_16x9 = (96, 96, 1824, 984)
AST_16x9 = T.AST_16x9
LOWER_16x9 = (0, 918, 1920, 1080)
SAFE_9x16 = (48, 400, 888, 1248)
AST_9x16 = (T.AST_9x16["cx"] - T.AST_9x16["size"] // 2, T.AST_9x16["cy"] - T.AST_9x16["size"] // 2,
            T.AST_9x16["cx"] + T.AST_9x16["size"] // 2, T.AST_9x16["cy"] + T.AST_9x16["size"] // 2)


def _intersects(a, b) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _inside(a, outer) -> bool:
    return a[0] >= outer[0] and a[1] >= outer[1] and a[2] <= outer[2] and a[3] <= outer[3]


def validate_spec(spec: dict) -> list[str]:
    """Return validation error messages for a motion_kit spec; empty list means valid."""
    errs: list[str] = []
    fmt = spec.get("format", "16x9")
    if fmt not in ("16x9", "9x16", "card"):
        errs.append(f"format must be 16x9, 9x16 or card, got {fmt!r}")
        return errs
    beats = spec.get("beats")
    if not isinstance(beats, list) or not beats:
        errs.append("beats must be a non-empty list")
        return errs
    for i, bt in enumerate(beats):
        tag = f"beats[{i}]"
        if bt.get("kind") not in MOTIFS:
            errs.append(f"{tag}: unknown kind {bt.get('kind')!r} (use {', '.join(MOTIFS)})")
        a, b = bt.get("a"), bt.get("b")
        if not (isinstance(a, (int, float)) and isinstance(b, (int, float)) and 0 <= a < b):
            errs.append(f"{tag}: requires 0 <= a < b")
        elif b - a < 0.5:
            errs.append(f"{tag}: beat shorter than 0.5 s ({b - a:.2f} s)")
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
    return errs


def main(argv=None) -> int:
    if len(argv or sys.argv) < 2:
        print("usage: validate_motion.py <beats.json>", file=sys.stderr)
        return 2
    spec = json.loads(Path((argv or sys.argv)[1]).read_text())
    errs = validate_spec(spec)
    for e in errs:
        print("ERROR:", e)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
