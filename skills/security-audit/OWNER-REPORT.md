# Owner report

Use this file only when the user has a report format specification with the files `REPORT.md`, `FINDINGS-DETAIL.md`, `NEEDS-VALIDATION.md`, and `BUGS.md`. The script writes these files from the data of a full audit, with Dutch headings and labels and the English text of the records. Without such a specification, `FINAL-REPORT.md` (unit review) or the Phase 6 files (six-phase audit) are the report.

The specification of the user wins over this file and over the script. Read it first. When it asks for something that the script does not write, correct the files by hand and tell the user what the script lacks.

## Steps

1. Finish the audit. For a unit review, `final-report.cjs` has written `$OUT/final.json` for the last time. For a six-phase audit, use this script in place of writing the Phase 6 files by hand: `findings.json` passes its validator. When the bug round was on, `bugs.json` passes `validate-findings.cjs --bugs`.
2. Write the files into the audit directory:

   ```bash
   node "$SKILL_DIR/owner-report.cjs" --out "$OUT" --project "<name>" --run "<run id>"
   ```

   The script refuses to replace a file that exists, because owners write the state of each fix into these files. Do not delete such a file to make the script run: ask the user.
3. Fill in the parts of `REPORT.md` that need the judgment of the parent, in the language of the specification: section 1 (agents, deviations, what is not covered), the pattern and the quickest gain in section 2, and section 7 (hardening notes and positive patterns). Use only facts of this audit. Leave the em dash where the audit has no fact. Do not change a record.
4. Check the files, and correct each difference:

   ```bash
   node "$SKILL_DIR/owner-report.cjs" --out "$OUT" --check
   ```

5. Read the files for secrets, e-mail addresses, and production hosts: the script does not find them.
6. Tell the user which files exist, the counts, and which fields hold an em dash.

## Records of a unit review

A unit review executes no code and has fewer fields than a six-phase record. The script does not hide that:

| Record of `final.json` | Record of the report |
|---|---|
| Finding that the second check confirmed, without `holds_if` | `F`, with the severity of the second check. `Waargenomen` starts with the fixed source-only sentence |
| Finding with `holds_if` | `NV`: the outside fact is the blocker and the owner check |
| Finding with the verdict `unclear`, or without a second check | `NV`: the reason is the blocker |
| Primitive | `NV`: what it needs is the blocker |
| Fact for the owners that decides no finding | `NV` |
| Refuted or not security | One line in the coverage section |

An `NV` record has no severity field, so the severity that the audit gave is in its description. `Bedoeld gedrag`, `Input`, `Begrensde reproductie`, the likelihood score, the impact score, and `Lokaal oplossen` are an em dash: a unit review does not produce them. Do not fill them from imagination. When the owners need a reproduction for a finding, run a scoped six-phase audit on it.

The numbers follow the severity order of one audit. They are not stable between two audits: use the id of the finding (`F-...`, in the description) or the fingerprint to compare audits.

`--check` compares with the numbers that the script gives. A report that was written by hand, or merged with another audit and kept its old numbers, can show differences that are not mistakes: compare those records by fingerprint.
