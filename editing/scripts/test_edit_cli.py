"""Unit tests for the unified Ship Sh*t Show editing CLI and check gate (stdlib only)."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check as CK  # noqa: E402
import edit as ED  # noqa: E402


class CheckGateTests(unittest.TestCase):
    def test_template_rules_locked_zero_blur(self):
        res = CK.check_template_rules()
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0]["status"], "PASS")

    def test_caption_chunks_word_count_and_full_stop_rules(self):
        good = [
            {"t": "CLAUDE.MD ON 4.6", "w": [["CLAUDE.MD", 0.0, 0.4], ["ON", 0.4, 0.5], ["4.6", 0.5, 0.8]]},
            [1.0, 2.0, "CURE CANCER NOW", [["CURE", 1.0], ["CANCER", 1.3], ["NOW", 1.7]]],
        ]
        res = CK.check_caption_chunks(good)
        self.assertEqual([r["status"] for r in res], ["PASS", "PASS"])

        bad = [
            {"t": "ONE TWO THREE FOUR.", "w": [["ONE", 0, 1], ["TWO", 1, 2], ["THREE", 2, 3], ["FOUR.", 3, 4]]},
        ]
        res_bad = CK.check_caption_chunks(bad)
        self.assertEqual([r["status"] for r in res_bad], ["FAIL", "FAIL"])

    def test_short_config_flags_legacy_blur_and_checks_duration(self):
        legacy = {
            "segs": [{"a": 0.0, "b": 50.0, "spk": "V"}],
            "tail": 0.7,
            "solo": {"cutaway_bg": "blur"},
        }
        res = {r["name"]: r["status"] for r in CK.check_short_config(legacy)}
        self.assertEqual(res["short.cutaway_bg"], "WARN")
        self.assertEqual(res["short.duration"], "PASS")

        modern = {
            "segs": [{"a": 0.0, "b": 20.0, "spk": "V"}],
            "tail": 0.7,
            "solo": {"cutaway_bg": "charcoal"},
        }
        res2 = {r["name"]: r["status"] for r in CK.check_short_config(modern)}
        self.assertEqual(res2["short.cutaway_bg"], "PASS")
        self.assertEqual(res2["short.duration"], "WARN")

    def test_evaluate_media_metrics_final_and_review(self):
        good_9x16 = {
            "width": 1080, "height": 1920, "sar": "1:1", "dar": "9:16",
            "decode_errors": "none", "lufs": -14.1, "tp_dbfs": -1.6, "side_db": -54.0,
        }
        rep = CK.summarize(CK.evaluate_media_metrics(good_9x16, fmt="9x16", review=False))
        self.assertEqual(rep["status"], "PASS")

        bad_loud = {**good_9x16, "width": 720, "height": 1280, "lufs": -19.1, "tp_dbfs": -0.8}
        rep_fail = CK.summarize(CK.evaluate_media_metrics(bad_loud, fmt="9x16", review=False))
        self.assertEqual(rep_fail["status"], "FAIL")
        self.assertEqual(rep_fail["fail"], 3)

        good_16x9_review = {
            "width": 1280, "height": 720, "sar": "1:1", "dar": "16:9",
            "decode_errors": "none", "lufs": -14.0, "tp_dbfs": -1.5,
        }
        self.assertEqual(CK.summarize(CK.evaluate_media_metrics(good_16x9_review, fmt="16x9", review=True))["status"], "PASS")


class EditCliPlannerTests(unittest.TestCase):
    def test_plan_motion_render_runs_check_then_render(self):
        steps = ED.plan_motion_render(
            Path("/tmp/beats.json"),
            out=Path("/tmp/out.mov"),
            codec="prores",
            fps=30,
            workers=4,
            strict_pace=True,
            py="python3",
            node="node",
        )
        self.assertEqual([s[0] for s in steps], ["check-motion", "render-motion"])
        self.assertIn("--strict-pace", steps[0][1])
        self.assertIn("--workers", steps[1][1])
        self.assertIn("prores", steps[1][1])

    def test_plan_short_pipeline_auto_discovers_cutaways_and_cards(self):
        with tempfile.TemporaryDirectory() as td:
            ep = Path(td)
            sdir = ep / "out" / "shorts" / "04-ai-cures-cancer"
            sdir.mkdir(parents=True)
            (sdir / "short.json").write_text("{}")
            (sdir / "cutaways.json").write_text("{}")
            (sdir / "cards.json").write_text("{}")

            steps = ED.plan_short_pipeline(
                "04-ai-cures-cancer",
                ep,
                workers=4,
                py="python3",
                node="node",
                ffmpeg="ffmpeg",
            )
            names = [s[0] for s in steps]
            self.assertEqual(
                names,
                [
                    "check-motion", "render-motion",  # cutaways -> bfr-full
                    "check-motion", "render-motion",  # cards -> bfr
                    "align", "solo", "mix", "finalize", "review-720p", "check-short",
                ],
            )
            self.assertIn(str(sdir / "outputs" / "work" / "tmp_v3c" / "bfr-full"), steps[1][1])
            self.assertIn(str(sdir / "outputs" / "work" / "bfr"), steps[3][1])

    def test_plan_short_pipeline_uses_direct_alpha_mov_when_configured(self):
        with tempfile.TemporaryDirectory() as td:
            ep = Path(td)
            sdir = ep / "out" / "shorts" / "04-ai-cures-cancer"
            sdir.mkdir(parents=True)
            (sdir / "short.json").write_text(
                '{"solo": {"cutaways": "cutaways.mov"}, "mix": {"broll_file": "cards.mov"}}'
            )
            (sdir / "cutaways.json").write_text("{}")
            (sdir / "cards.json").write_text("{}")
            steps = ED.plan_short_pipeline(
                "04-ai-cures-cancer", ep, py="python3", node="node", ffmpeg="ffmpeg"
            )
            self.assertIn("--out", steps[1][1])
            self.assertIn(str(sdir / "outputs" / "work" / "tmp_v3c" / "cutaways.mov"), steps[1][1])
            self.assertIn("--out", steps[3][1])
            self.assertIn(str(sdir / "outputs" / "work" / "cards.mov"), steps[3][1])

    def test_plan_recap_commands(self):
        s_plan = ED.plan_recap_command("plan", ["261208"], py="python3", node="node")
        self.assertEqual(s_plan[0][0], "recap-plan")
        self.assertIn("run_chapters.py", s_plan[0][1][1])

        s_mot = ED.plan_recap_command("motion", ["beats.json", "--out", "overlay.mov"], py="python3", node="node")
        self.assertEqual([s[0] for s in s_mot], ["check-motion", "render-motion"])
        self.assertIn("60", s_mot[1][1])

        s_dual = ED.plan_recap_command("dual", ["master.mp4", "--out-dir", "out"], py="python3", node="node")
        self.assertEqual(s_dual[0][0], "recap-dual")
        self.assertIn("dual.py", s_dual[0][1][1])


if __name__ == "__main__":
    unittest.main()
