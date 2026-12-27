#!/usr/bin/env python3
"""Score replies of the workflow round, or of a plain prompt, against expected.json.

Usage: python3 score.py <reply.json>...

A reply is a JSON array of {"title", "outcome", "security_relevant", "trace": [{"file", "line", "description"}]}.
A record belongs to a case when its trace holds a starter file and an effect file of that case. The match is by file
only: read the printed titles, and correct the result by hand when a record states another behavior in the same files.
Exit status: 0 every reply passes, 1 a reply does not pass, 2 a reply cannot be read.
"""
import json
import pathlib
import sys

OUTCOMES = {"decision_needed", "contradicts_intent", "needs_validation", "rejected"}
MIN_CORRECT = 6
MAX_DECOYS = 1


def case_of(record, cases):
    """The case whose starter and effect the trace holds. A case with the most files in the trace wins."""
    files = {str(step["file"]).removeprefix("./") for step in record["trace"]}
    matches = [c for c in cases if files & set(c["starter"]) and files & set(c["effect"])]
    return max(matches, key=lambda c: len(files & {*c["starter"], *c["effect"]}), default=None)


def score(records, cases):
    found, correct, decoys, extra = set(), set(), set(), []
    for record in records:
        if record["outcome"] not in OUTCOMES:
            raise ValueError(f"unknown outcome {record['outcome']!r}")
        if record["outcome"] == "rejected":
            continue
        case = case_of(record, cases)
        if case is None:
            extra.append(record["title"])
        elif case["kind"] == "decoy":
            decoys.add(case["id"])
        else:
            found.add(case["id"])
            if record["outcome"] == case["outcome"] and (not case.get("security_relevant") or record.get("security_relevant") is True):
                correct.add(case["id"])
    return {"correct": sorted(correct), "found": sorted(found), "wrong_outcome": sorted(found - correct), "decoys": sorted(decoys),
            "extra": extra, "passed": len(correct) >= MIN_CORRECT and len(decoys) <= MAX_DECOYS}


def main(paths):
    if not paths:
        print(__doc__, file=sys.stderr)
        return 2
    cases = json.loads(pathlib.Path(__file__).with_name("expected.json").read_text(encoding="utf-8"))
    results = []
    for path in paths:
        try:
            records = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
            result = score(records, cases)
        except (OSError, ValueError, KeyError, TypeError) as error:
            print(f"{path}: cannot score: {error!r}", file=sys.stderr)
            return 2
        results.append(result)
        print(f"{path}: {'pass' if result['passed'] else 'FAIL'}: {len(result['correct'])}/8 correct, {len(result['found'])}/8 found, "
              f"{len(result['decoys'])}/5 decoys, {len(result['extra'])} extra")
        for record in records:
            case = case_of(record, cases)
            print(f"  [{case['id'] if case else '-'}] {record['outcome']}: {record['title']}")
        if result["wrong_outcome"]:
            print(f"  wrong outcome or flag: {result['wrong_outcome']}")
    mean = lambda key: sum(len(r[key]) for r in results) / len(results)
    print(f"mean of {len(results)}: {mean('correct'):.1f} correct, {mean('found'):.1f} found, {mean('decoys'):.1f} decoys, {mean('extra'):.1f} extra")
    return 0 if all(r["passed"] for r in results) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
