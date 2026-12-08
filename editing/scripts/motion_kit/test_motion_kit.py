"""Unit tests for the shared GSAP + SVG motion_kit validator (stdlib only)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import validate_motion as V  # noqa: E402


class MotionKitTests(unittest.TestCase):
    def test_valid_16x9_and_9x16_specs_pass(self):
        self.assertEqual(V.validate_spec({
            "format": "16x9",
            "beats": [
                {"kind": "stat_counter", "a": 1.0, "b": 4.5, "to": -40, "suffix": "%", "box": [140, 120, 1480, 720]},
                {"kind": "timeline", "a": 5.0, "b": 10.0, "nodes": [{"date": "30 Nov", "label": "Papers"}]},
            ],
        }), [])
        self.assertEqual(V.validate_spec({
            "format": "9x16",
            "beats": [{"kind": "bar_compare", "a": 2.0, "b": 6.0, "box": [76, 540, 800, 560]}],
        }), [])

    def test_rejects_asterisk_overlap_and_short_beat(self):
        errs = V.validate_spec({
            "format": "16x9",
            "beats": [
                {"kind": "stat_counter", "a": 1.0, "b": 1.2, "box": [1650, 100, 170, 200]},
            ],
        })
        joined = " | ".join(errs)
        self.assertIn("shorter than 0.5 s", joined)
        self.assertIn("16:9 asterisk", joined)

    def test_rejects_9x16_asterisk_overlap_and_unknown_motif(self):
        errs = V.validate_spec({
            "format": "9x16",
            "beats": [{"kind": "sparkle", "a": 0.0, "b": 3.0, "box": [750, 410, 120, 120]}],
        })
        joined = " | ".join(errs)
        self.assertIn("unknown kind", joined)
        self.assertIn("9:16 red asterisk", joined)


if __name__ == "__main__":
    unittest.main()
