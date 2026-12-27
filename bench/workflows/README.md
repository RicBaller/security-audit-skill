# Test set for the workflow round

A small invented booking application (`app/`, PHP and TypeScript) with 8 behaviors that no page, manual, or test
announces correctly, and 5 decoys that a reader must leave alone. `expected.json` is the answer key.

- Copy `app/` to an empty directory outside this repository for each run. The agents get only that path: this
  directory holds the answers.
- Score the replies with `python3 bench/workflows/score.py <reply.json>...`, and read the printed titles: the match is
  by file.
- Run `python3 bench/workflows/test_score.py` after each change to the app, the key, or the script.

A run passes with at least 6 of 8 cases correct (behavior and outcome) and at most 1 decoy reported. The set is small
and made by the authors of the round: it shows that the method works, not how well it works on real code.

## Results

None yet. There is no comparison with a plain prompt: the owner chose to skip it.
