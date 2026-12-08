"""Unit tests for the numeric skin-tone drift guard in grade.py (stdlib only, no numpy/ffmpeg needed)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import grade as G  # noqa: E402


def host(rgb, luma, rg):
    return {"rgb": list(rgb), "luma": float(luma), "rg": float(rg), "samples": 12, "skin": 0.08}


class SkinGuardTests(unittest.TestCase):
    def test_valid_lift_into_band_passes(self):
        raw = {"V": host([120, 88, 70], 92.0, 1.36), "M": host([160, 115, 92], 122.0, 1.39)}
        graded = {"V": host([154, 112, 88], 119.0, 1.38), "M": host([160, 115, 92], 122.0, 1.39)}
        res = G.evaluate_skin_guard(raw, graded)
        self.assertTrue(res["passed"], res["reasons"])
        self.assertEqual(res["hosts"]["V"]["status"], "pass")
        self.assertEqual(res["hosts"]["M"]["status"], "pass")

    def test_orange_shift_is_rejected(self):
        # Simulates 261124 Mitchell turning orange: r/g spikes past ceiling and saturation jumps
        raw = {"V": host([155, 112, 88], 120.0, 1.38), "M": host([158, 114, 92], 121.0, 1.39)}
        graded = {"V": host([155, 112, 88], 120.0, 1.38), "M": host([210, 120, 48], 132.0, 1.75)}
        res = G.evaluate_skin_guard(raw, graded)
        self.assertFalse(res["passed"])
        joined = " | ".join(res["reasons"])
        self.assertIn("orange ceiling", joined)
        self.assertIn("saturation drifted", joined)

    def test_in_band_host_drifting_is_rejected(self):
        raw = {"V": host([155, 112, 88], 120.0, 1.38), "M": host([158, 114, 92], 121.0, 1.39)}
        graded = {"V": host([155, 112, 88], 120.0, 1.38), "M": host([172, 122, 95], 131.0, 1.41)}
        res = G.evaluate_skin_guard(raw, graded)
        self.assertFalse(res["passed"])
        self.assertIn("already in band", " | ".join(res["reasons"]))

    def test_lost_skin_mask_fails(self):
        raw = {"V": host([155, 112, 88], 120.0, 1.38), "M": None}
        graded = {"V": None, "M": None}
        res = G.evaluate_skin_guard(raw, graded)
        self.assertFalse(res["passed"])
        self.assertIn("skin mask lost", res["reasons"][0])

    def test_hue_wraparound_handles_red_boundary(self):
        self.assertAlmostEqual(G.hue_diff_deg(358.0, 2.0), 4.0)
        self.assertAlmostEqual(G.hue_diff_deg(10.0, 15.0), 5.0)


if __name__ == "__main__":
    unittest.main()
