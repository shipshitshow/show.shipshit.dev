"""Tests for the pure logic of the solo Shorts layout (solo.py) and the music bed in mix.py.

Run: python3 -m unittest discover -s editing/scripts/shorts   (also run by CI through
apps/app/src/lib/__tests__/editing-shorts-python.test.ts). No Pillow or ffmpeg needed.
"""
import re
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import finalize as F  # noqa: E402
import mix as M  # noqa: E402
import solo as S  # noqa: E402


class SoloSpec(unittest.TestCase):
    def test_default_is_the_full_bleed_layout(self):
        spec = S.solo_spec({})
        self.assertEqual(spec["card"], "full")
        self.assertEqual((spec["y0"], spec["ph"]), (0, S.H))                 # 279x496 is exactly 9:16: no bands
        self.assertEqual(spec["broll_xy"], [238, 1250])
        self.assertGreater(spec["broll_xy"][1], spec["cap_cy"])               # the card sits below the captions

    def test_full_layout_keeps_the_asterisk_top_right(self):
        # No layout overrides "ast", so build.AST (cx 820, cy 460, inside GRAPHICS_SAFE_BOX) applies: top right
        # (Vincent, 2026-12-02: the stamp on the left was wrong).
        for card in S.LAYOUTS:
            self.assertNotIn("ast", S.solo_spec({"solo": {"card": card}}), card)

    def test_per_short_full_override_passes_through(self):
        spec = S.solo_spec({"solo": {"speaker": "J", "full": {"cap_cy": 1320, "broll_xy": [238, 1385]}}})
        self.assertEqual((spec["cap_cy"], spec["broll_xy"]), (1320, [238, 1385]))
        self.assertEqual(spec["tiles"]["J"], S.LAYOUTS["full"]["tiles"]["J"])

    def test_every_layout_fits_the_frame_and_the_tiles(self):
        for card in S.LAYOUTS:
            spec = S.solo_spec({"solo": {"card": card}})
            self.assertLessEqual(spec["y0"] + spec["ph"], S.H, card)

    def test_card_zone_stays_off_the_panel(self):
        # The card frames are 460x280 with the opaque card from y19 to y261. In the banded layouts it must sit in the
        # charcoal, never on a face (the full layout has no band: its card sits on the video below the captions).
        for card in ("top", "bottom"):
            spec = S.solo_spec({"solo": {"card": card}})
            _, y = spec["broll_xy"]
            top, bottom = y + 19, y + 261
            panel = (spec["y0"], spec["y0"] + spec["ph"])
            self.assertTrue(bottom <= panel[0] or top >= panel[1], f"{card}: card y{top}-{bottom} overlaps panel {panel}")

    def test_defaults_stay_off_the_name_labels(self):
        for card in S.LAYOUTS:
            self.assertEqual(S.label_warnings(S.solo_spec({"solo": {"card": card}})), [], card)

    def test_tile_override_merges_over_the_layout(self):
        spec = S.solo_spec({"solo": {"card": "top", "top": {"tiles": {"M": [1200, 30]}}}})
        self.assertEqual(spec["tiles"]["M"], [1200, 30])
        self.assertEqual(spec["tiles"]["V"], S.LAYOUTS["top"]["tiles"]["V"])

    def test_rejects_unknown_card(self):
        with self.assertRaises(ValueError):
            S.solo_spec({"solo": {"card": "middle"}})

    def test_rejects_a_window_that_shows_a_neighbour(self):
        with self.assertRaises(ValueError):
            S.solo_spec({"solo": {"full": {"tiles": {"V": [700, 24]}}}})     # 700 + 279 > 948, into Mitchell's tile

    def test_rejects_a_panel_taller_than_the_frame(self):
        with self.assertRaises(ValueError):
            S.solo_spec({"solo": {"w": 200}})                                 # 1080*478/200 = 2581 px

    def test_seg_speakers_default_and_override(self):
        cfg = {"solo": {"speaker": "M"}, "segs": [{"a": 0, "b": 1}, {"a": 1, "b": 2, "spk": "V"}]}
        self.assertEqual(S.seg_speakers(cfg), ["M", "V"])

    def test_piece_filter_crops_the_speaker_window(self):
        spec = S.solo_spec({})
        f = S.piece_filter(0, spec, "J", 90)
        x, y = spec["tiles"]["J"]
        self.assertIn(f"crop={spec['w']}:{spec['h']}:{x}:{y}", f)
        self.assertIn(f"pad=1080:1920:0:{spec['y0']}", f)
        self.assertIn("trim=end_frame=90", f)


class MusicBed(unittest.TestCase):
    def _trim(self, dur, **mix):
        fc = M.build_filter({**M.DEFAULTS, **mix}, 1, dur, broll=True)
        return float(re.search(r"atrim=start=[\d.]+:duration=([\d.]+)", fc).group(1))

    def test_music_starts_at_zero_and_runs_to_the_end(self):
        # Vincent, 2026-12-02: no silent intro. The bed covers the whole Short, however long.
        self.assertEqual(M.DEFAULTS["music_start_ms"], 0)
        self.assertAlmostEqual(self._trim(58.0), 58.0)
        self.assertAlmostEqual(self._trim(58.0, music_start_ms=8000), 50.0)

    def test_music_length_never_below_one_second(self):
        self.assertEqual(self._trim(5.0, music_start_ms=8000), 1)

    def test_music_is_quieter_than_the_first_cut(self):
        self.assertLess(M.DEFAULTS["music_db"], -28)

    def test_each_short_starts_the_track_somewhere_else(self):
        offs = [M.music_offset(f"0{n}-slug", 182.86) for n in range(1, 9)]
        self.assertEqual(len(set(offs)), 8)
        self.assertEqual(offs[0], 0.0)
        self.assertTrue(all(o + 60 <= 182.86 for o in offs), offs)         # a 60 s Short never runs off the end
        fc = M.build_filter({**M.DEFAULTS, "music_offset_s": 35.1}, 1, 45.0, broll=False)
        self.assertIn("atrim=start=35.10:duration=45.000", fc)

    def test_voice_stays_at_unity_and_mix_does_not_normalize(self):
        fc = M.build_filter(dict(M.DEFAULTS), 1, 40.0, broll=False)
        self.assertIn("normalize=0", fc)
        self.assertRegex(fc, r"weights='1( 1)*'")

    def test_card_overlay_uses_broll_xy(self):
        fc = M.build_filter({**M.DEFAULTS, "broll_xy": [28, 390]}, 1, 40.0, broll=True)
        self.assertIn("overlay=28:390", fc)


class TruePeakGuard(unittest.TestCase):
    def test_no_trim_at_or_under_the_target(self):
        self.assertIsNone(F.tp_trim("-1.50"))
        self.assertIsNone(F.tp_trim("-3.2"))

    def test_trim_lands_under_the_target_with_margin(self):
        for tp in ("-1.49", "-1.24", "0.5"):
            trim = F.tp_trim(tp)
            self.assertLess(trim, 0)
            self.assertAlmostEqual(float(tp) + trim, F.TP_MAX - F.TP_MARGIN_DB, places=2)


if __name__ == "__main__":
    unittest.main()
