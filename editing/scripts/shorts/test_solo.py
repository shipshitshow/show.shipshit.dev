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
            S.solo_spec({"solo": {"card": "top", "w": 200}})                  # 1080*478/200 = 2581 px

    def test_top_level_w_does_not_override_the_layouts_own_width(self):
        spec = S.solo_spec({"solo": {"w": 420}})                              # full sets w 279: still a 1920 panel
        self.assertEqual((spec["w"], spec["ph"]), (279, S.H))
        self.assertEqual(S.solo_spec({"solo": {"card": "top", "w": 420}})["w"], 420)   # top sets none: fallback applies
        self.assertEqual(S.solo_spec({"solo": {"w": 420, "full": {"w": 279}}})["w"], 279)

    def test_top_level_ast_passes_through_and_a_layout_ast_wins(self):
        ast = {"cx": 100, "cy": 200}
        self.assertEqual(S.solo_spec({"solo": {"ast": ast}})["ast"], ast)
        self.assertEqual(S.solo_spec({"solo": {"ast": ast, "full": {"ast": {"cx": 5}}}})["ast"], {"cx": 5})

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

    def test_two_host_tile_boxes_and_per_speaker_rect(self):
        cfg = {
            "solo": {
                "tile_boxes": "2host",
                "full": {
                    "w": 540,
                    "h": 960,
                    "tiles": {"V": [176, 0], "M": [1038, 24], "VS": [80, 0, 292, 520]},
                },
            }
        }
        spec = S.solo_spec(cfg)
        self.assertEqual(spec["ph"], 1920)
        self.assertEqual(S.label_warnings(spec), [])
        self.assertIn("crop=292:520:80:0", S.piece_filter(0, spec, "VS", 30))
        self.assertIn("crop=540:960:176:0", S.piece_filter(1, spec, "V", 30))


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


class Opening(unittest.TestCase):
    # Vincent, 2026-12-02: the asterisk plate, then the unchanged pixel break, on every Short; music still from 0 s.
    OPEN = {"hold": 0.2, "reveal": 0.5, "input": 5}

    def _fc(self, broll=True, **mix):
        return M.build_filter({**M.DEFAULTS, "whooshes_ms": [1000], "ticks_ms": [2000], **mix}, 1, 40.2, broll, self.OPEN)

    def test_on_by_default_and_from_the_shared_template(self):
        self.assertTrue(M.DEFAULTS["open"])
        self.assertEqual(M.DEFAULTS["music_db"], M.T.MUSIC["db"])
        self.assertIs(M.music_offset, M.T.music_offset)

    def test_voice_and_sfx_move_by_the_hold_music_does_not(self):
        fc = self._fc()
        self.assertIn("adelay=200|200[v]", fc)
        self.assertIn("adelay=1200|1200", fc)
        self.assertIn("adelay=2200|2200", fc)
        music = next(c for c in fc.split(";") if c.startswith("[2:a]"))
        self.assertIn("adelay=0|0,", music)                              # music_start_ms only, no hold
        self.assertIn("duration=40.200", music)

    def test_segment_replaces_the_first_frames_after_the_broll(self):
        fc = self._fc()
        self.assertIn("overlay=238:1250:format=auto:shortest=0:eof_action=pass[bo]", fc)
        self.assertIn("[bo]trim=start=0.5000,setpts=PTS-STARTPTS", fc)
        self.assertIn("[5:v]fps=30,setsar=1", fc)
        self.assertTrue(fc.endswith("[op][body]concat=n=2:v=1:a=0[vo]"))
        self.assertIn("[0:v]trim=start=0.5000", self._fc(broll=False))

    def test_no_opening_leaves_the_mix_as_it_was(self):
        fc = M.build_filter({**M.DEFAULTS, "whooshes_ms": [1000]}, 1, 40.0, broll=True)
        self.assertNotIn("concat", fc)
        self.assertEqual(fc.split(";")[0], f"[0:a]{M.STEREO}[v]")
        self.assertIn("adelay=1000|1000", fc)
        self.assertIn("eof_action=pass[vo]", fc)


class TruePeakGuard(unittest.TestCase):
    def test_no_trim_at_or_under_the_target(self):
        self.assertIsNone(F.tp_trim("-1.50"))
        self.assertIsNone(F.tp_trim("-3.2"))

    def test_trim_lands_under_the_target_with_margin(self):
        for tp in ("-1.49", "-1.24", "0.5"):
            trim = F.tp_trim(tp)
            self.assertLess(trim, 0)
            self.assertAlmostEqual(float(tp) + trim, F.TP_MAX - F.TP_MARGIN_DB, places=2)


class RunShortPlan(unittest.TestCase):
    def test_plan_chains_align_solo_mix_finalize_and_audit(self):
        import run_short as R
        steps = R.plan_steps("01-test", Path("/tmp/ep"), py="python3")
        names = [n for n, _ in steps]
        self.assertEqual(names[:4], ["align", "solo", "mix", "finalize"])
        self.assertIn("cutaudit", names)

    def test_still_mode_stops_after_solo(self):
        import run_short as R
        steps = R.plan_steps("01-test", Path("/tmp/ep"), still="5.0", skip_align=True, py="python3")
        self.assertEqual([n for n, _ in steps], ["solo-still"])
        self.assertIn("--still", steps[0][1])


class Cutaways(unittest.TestCase):
    def test_template_defaults_to_snappy_fullsize_charcoal_and_zero_blur(self):
        self.assertEqual(S.C.T.CUTAWAY, "charcoal")
        self.assertEqual(S.BLUR_SIGMA, 0)
        self.assertEqual(S.CUTAWAY_MAX_S, 3.0)

    def test_charcoal_cutaway_overlays_directly_without_blur_or_dim(self):
        fc, label = S.cutaway_filter("vc", 5, "charcoal", [(16.38, 18.70)])
        self.assertEqual(label, "vcut")
        self.assertEqual(fc, ";[vc][5:v]overlay=0:0:eof_action=pass[vcut]")
        self.assertNotIn("gblur", fc)
        self.assertNotIn("colorchannelmixer", fc)

    def test_legacy_blur_skips_gblur_when_sigma_is_zero(self):
        fc, label = S.cutaway_filter("vc", 5, "blur", [(16.38, 18.70)])
        self.assertEqual(label, "vcut")
        self.assertNotIn("gblur", fc)

    def test_cutaway_pace_warnings_flags_lingering_cutaways(self):
        self.assertEqual(S.cutaway_pace_warnings([(16.38, 18.70)]), [])
        warns = S.cutaway_pace_warnings([(16.30, 22.60)])
        self.assertEqual(warns, [(16.30, 22.60, 6.3)])


if __name__ == "__main__":
    unittest.main()
