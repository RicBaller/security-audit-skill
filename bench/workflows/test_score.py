#!/usr/bin/env python3
"""Tests of score.py and of the test app. Run: python3 bench/workflows/test_score.py"""
import json
import pathlib
import re
import unittest

from score import score

HERE = pathlib.Path(__file__).parent
CASES = json.loads((HERE / "expected.json").read_text(encoding="utf-8"))
REAL = [c for c in CASES if c["kind"] == "real"]
DECOYS = [c for c in CASES if c["kind"] == "decoy"]


def record(case, **change):
    files = dict.fromkeys([case["starter"][0], case["effect"][0]])
    return {"title": case["name"], "verdict": case.get("outcome", "decision_needed"), "security_relevant": case.get("security_relevant", False),
            "trace": [{"file": f, "line": 1, "description": "x"} for f in files], **change}


class Score(unittest.TestCase):
    def test_limits(self):
        self.assertEqual(len(score([record(c) for c in REAL], CASES)["correct"]), 8)
        self.assertTrue(score([record(c) for c in REAL[:6]] + [record(DECOYS[0])], CASES)["passed"])
        self.assertFalse(score([record(c) for c in REAL[:5]], CASES)["passed"])
        self.assertFalse(score([record(c) for c in REAL + DECOYS[:2]], CASES)["passed"])

    def test_each_case_matches_only_itself(self):
        for case in CASES:
            result = score([record(case)], CASES)
            self.assertEqual(result["found"] + result["decoys"], [case["id"]])

    def test_wrong_outcome_or_flag_is_found_but_not_correct(self):
        result = score([record(REAL[6], verdict="decision_needed"), record(REAL[5], security_relevant=False)], CASES)
        self.assertEqual((result["found"], result["correct"], result["wrong_outcome"]), ([6, 7], [], [6, 7]))

    def test_rejected_duplicate_extra_and_unknown(self):
        other = record(REAL[0], title="other", trace=[{"file": "web/src/api.ts", "line": 1, "description": "x"}])
        result = score([record(DECOYS[0], verdict="rejected"), record(REAL[0]), record(REAL[0]), other], CASES)
        self.assertEqual((result["decoys"], result["correct"], result["extra"]), ([], [1], ["other"]))
        with self.assertRaises(ValueError):
            score([record(REAL[0], verdict="bug")], CASES)


class App(unittest.TestCase):
    def test_files_exist_and_give_nothing_away(self):
        for case in CASES:
            for name in case["starter"] + case["effect"]:
                self.assertTrue((HERE / "app" / name).is_file(), name)
        for path in (HERE / "app").rglob("*"):
            if path.is_file():
                self.assertNotRegex(path.read_text(encoding="utf-8"), re.compile(r"implicit|workflow|decoy|unannounced|side effect|bench", re.I), path)


if __name__ == "__main__":
    unittest.main()
