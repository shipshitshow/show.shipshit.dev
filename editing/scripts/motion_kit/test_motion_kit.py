"""Unit tests for the shared SVG motion_kit validator (stdlib only)."""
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
                {"kind": "curve", "a": 11.0, "b": 13.8, "mode": "cutaway", "box": [140, 120, 1480, 720]},
            ],
        }), [])
        self.assertEqual(V.validate_spec({
            "format": "9x16",
            "beats": [
                {"kind": "bar_compare", "a": 2.0, "b": 6.0, "box": [76, 540, 800, 560]},
                {"kind": "helix", "mode": "cutaway", "a": 19.8, "b": 22.8, "box": [48, 530, 840, 550]},
                {"kind": "shield", "mode": "cutaway", "a": 27.4, "b": 30.2, "box": [48, 530, 840, 550]},
                {"kind": "calendar_stamp", "a": 38.4, "b": 41.2, "box": [48, 530, 840, 550]},
            ],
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

    def test_enforces_dec9_cutaway_pace_blur_and_caption_band(self):
        spec = {
            "format": "9x16",
            "cutaway_bg": "blur",
            "beats": [
                {"kind": "helix", "mode": "cutaway", "a": 10.0, "b": 18.0, "reveal": 0.8, "box": [48, 530, 840, 650]},
            ],
        }
        errs, warns = V.audit_spec(spec, strict_pace=False)
        self.assertIn("blur cutaways are retired", " | ".join(errs))
        self.assertIn("exceeds 0.5 s max", " | ".join(errs))
        self.assertIn("karaoke caption band", " | ".join(errs))
        self.assertIn("exceeds snappy max 3.0 s", " | ".join(warns))

        strict_errs, strict_warns = V.audit_spec(spec, strict_pace=True)
        self.assertEqual(strict_warns, [])
        self.assertIn("exceeds snappy max 3.0 s", " | ".join(strict_errs))


if __name__ == "__main__":
    unittest.main()
