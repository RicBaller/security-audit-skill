# Functional Bug Round

An optional round that hunts functional bugs: behavior that contradicts intended behavior the source itself states. It reuses the reconnaissance, sandbox, and promotion setup of the security audit, but it has its own budget, its own schema (`bug-schema.json`), and its own output (`bugs.json`). It never adds coverage-ledger units and never changes `findings.json`.

## When it runs

Run this round only when `run-metadata.json.bug_round.enabled` is `true`. The default is a `bug_round` object whose only field is `enabled` set to `false`; the user turns it on. When the user enables the round at setup, the parent sets `bug_round.status` to `planned`. When enabled, `bug_round` holds `enabled`, `budget` (integer or null), `subsystems` (array), `status` (`planned`, `complete`, `incomplete`, or `skipped`), and `incomplete_reason` (string or null).

The round runs after Phase 5 and before Phase 6, so Phase 6 writes every output at once. The six phase numbers do not change.

If `run_status` is `incomplete` when Phase 5 ends, launch nothing: set `bug_round.status` to `skipped` and `bug_round.incomplete_reason` to `security_run_incomplete`. Phase 6 discloses the skip.

## Inputs

- **Subsystems.** Take the subsystems from `architecture.md` and record them in `bug_round.subsystems`. In a `quick` run, use one assignment that covers every in-scope subsystem. In a scoped run, use only in-scope subsystems.
- **Seed leads per subsystem.** From `findings.json`, take `rejected` records that failed only because no trust boundary or security result existed, and from ledger bookkeeping take hunter `hardening` notes that describe a functional defect. Give each lead, limited to its source fingerprint or note, title, and one-sentence claim, to the hunter of the matching subsystem. Hunters also hunt from scratch; a lead is a starting point, not a candidate.
- **Prior runs are not used.** This round does not read prior `bugs.json` files or carry prior records. B/BNV report numbering is defined by the report format.

## Budget

`bug_round.budget` is additional to and not counted in the security `budget`. It is spent only after Phase 5 completes, and security reserves are never available to it.

- Before launching hunters, reserve about 30% of the bug budget for verifiers, rounded up, and at least one verifier. Hunters use the rest (the hunting allowance), one per subsystem in the order `architecture.md` lists them. A subsystem the hunting allowance cannot reach is not hunted; see Unhunted subsystems below.
- If `bug_round.budget` is `null`, launch one hunter per subsystem and one verifier per unique candidate, with no cap. State the expected agent count to the user before the first hunter.
- If the budget runs out before every candidate is validated, validate candidates in fingerprint order, set `bug_round.status` to `incomplete` and `bug_round.incomplete_reason` to `bug_validation_budget_exhausted`, and leave every unvalidated candidate out of `bugs.json`. An incomplete bug round does not make the security run incomplete.

## Bug hunters (subagent_type: `general`)

Before launch, the parent sets a canonical lowercase agent ID for each hunter and creates its `agents/<agent-id>/scratch/` and parent-owned `artifacts/`, as for security hunters. Bug hunters read source and parent-provided context, write only to their own `scratch/`, and return one structured result through the Task tool. They never write retained artifacts or edit target source, `architecture.md`, `coverage-ledger.json`, `findings.json`, `bugs.json`, or another agent's files.

### Required bug-hunter prompt

Every bug-hunter prompt contains these parts in this order:

1. The bug-hunter preamble below.
2. The assigned subsystem name and its repository-relative starting paths, plus the architecture facts needed to read them.
3. The seed leads for this subsystem, or the statement that there are none.
4. From `FUNCTIONAL-BUGS.md`, copied verbatim: `Core discipline (include in every bug-hunter prompt)`, every bold bug class with its paragraph, `Universal moves (apply across the above)`, and `Validation rules (apply before reporting ANY bug)`. Do not send block names alone.
5. The promotion procedure block below, copied verbatim.
6. The unique scratch/artifact paths, safe agent ID, predeclared promotion allowlist and byte limits, the Bug-hunter result block below, and the `confirmed` and `needs_validation` branches of `bug-schema.json` copied verbatim.

#### Bug-hunter preamble — include in every bug-hunter prompt

```text
## Functional bug-hunting method

Your goal is to find functional bugs in your assigned subsystem: behavior that
contradicts intended behavior the source itself states. You must return exactly one
JSON object matching the result contract at the end of this prompt.

Stay within source review and bounded local execution. Do not contact deployed
endpoints, provider APIs, registries, shared services, production data, or other
users. Use local dummy data only. Target-controlled builds, tests, and processes may
run only inside the parent-approved OS-enforced sandbox: no external network, an
empty allowlisted environment, target and tools read-only, writes only to your
scratch directory, and low CPU, memory, process, file-size, disk, and wall-clock
limits. If any control is unavailable, do not execute: derive the result from source
and say that it was not run. Do not install or fetch tools. Only trusted parent-side
code may promote predeclared scratch-relative files, following the promotion
procedure block included verbatim in this prompt.

Start from each seed lead, then hunt the subsystem from scratch. For every candidate,
cite the source that states the intended behavior, give a concrete trigger, and
state the wrong result. Stop a line of investigation as soon as it is settled either
way. If a bug could have a security consequence, set `security_relevant: true` with
a `security_note` that gives the reason, and do not investigate it further.

Use one source-derived fingerprint per root cause. It must match
`^bug:[A-Za-z0-9][A-Za-z0-9._:/@+-]*$` (for example `bug:<module>:<slug>`) and must
not include a line, agent, impact, or verdict. Consolidate one root cause that shows
up on several paths into one candidate. Return an empty candidate array when nothing
survives the validation rules.
```

#### Promotion procedure — copy this promotion procedure verbatim into every bug-hunter prompt

```text
Artifact promotion procedure (trusted parent-side code only):
Reference only for you: the parent performs these steps; you never perform them.

Before execution, the parent opens and retains trusted, non-inheritable directory
descriptors for the agent's scratch/ and artifacts/ roots, and records an allowlist
of expected scratch-relative artifact files plus explicit per-file and cumulative
byte limits. Never pass those descriptors to the agent or sandbox. After the sandbox
and all its processes terminate, trusted parent-side code promotes each allowlisted
file separately:

1. Validate the declared relative path: reject absolute, empty, `.`, `..`, or
   symlinked components.
2. Walk each parent component from the retained scratch-root descriptor with
   no-follow directory-relative operations; never reopen by path.
3. Open the leaf no-follow and nonblocking.
4. Verify with `fstat` that it is a regular file with link count exactly one and
   within the recorded per-file and cumulative byte limits.
5. Enforce those limits again while reading from that descriptor.
6. Copy exactly the verified size, repeat `fstat`, and reject a changed identity,
   type, link count, or size.
7. For the destination, walk every parent component from the retained
   artifacts-root descriptor with no-follow directory-relative operations; require
   each existing component to be a real directory, and create any missing directory
   exclusively before reopening and verifying it no-follow.
8. Create the leaf exclusively without following links, verify that the opened
   destination is a regular file with link count exactly one, and copy from the
   verified source descriptor without reopening either path.
9. Use equivalent race-safe APIs on non-POSIX systems.
10. Never recursively copy or glob scratch, extract an archive into artifacts, or
    open or promote a symlink, FIFO, socket, device, directory, hard-linked file,
    changing file, or file that exceeds its bound.
11. If any check is unavailable, cannot be enforced, or fails, discard the scratch
    entry; if it is decisive evidence, retain `needs_validation` with the exact
    promotion blocker.
```

### Bug-hunter result

Return exactly one JSON object, with no surrounding prose:

```json
{
  "subsystem": "the assigned subsystem",
  "reviewed_paths": ["repo/relative/path"],
  "candidates": []
}
```

Each `candidates` entry follows a branch of `bug-schema.json` but uses `proposed_verdict` in place of `verdict`:

- `proposed_verdict` set to `confirmed`: include every field required by the `confirmed` branch other than `verdict`: `fingerprint`, `title`, `description`, `subsystem`, `root_cause`, `intended_behavior`, `trigger` (`inputs`, `instructions`, `observed_result`), `impact` (`score`, `reason`), `confidence` (`score`, `reason`), `remediation` (`strategy`, optional `code_changes` with `file_name` and `fixed_code`), ordered `trace`, `evidence`, and `security_relevant`. `trigger.observed_result` records the actual local output or the step-by-step source derivation, and says which one it is.
- `proposed_verdict` set to `needs_validation`: include every field required by that branch other than `verdict`: `fingerprint`, `title`, `description`, `subsystem`, `claimed_root_cause`, nonempty `blockers`, `validation_plan` with a `local` step, ordered `trace`, `evidence`, and `security_relevant`. Do not include `root_cause`, `intended_behavior`, `trigger`, `impact`, `confidence`, `remediation`, or `reason`.
- In both branches, `security_relevant` set to `true` requires a visible `security_note`; `false` forbids it.

All source paths are repository-relative, never absolute or traversal paths. A trace with several entries begins at `entrypoint`, ends at `sink`, and labels intermediate steps `propagation`. The parent discards a malformed or prose-wrapped result without repairing it. That subsystem is not hunted, unless the hunting allowance pays for one fresh hunter for it; that retry never comes from the verifier reserve. See Unhunted subsystems below.

## Bug verifiers (subagent_type: `general`)

The parent consolidates hunter candidates by fingerprint and then by root cause, and gives every unique candidate to a fresh `general` verifier that did not hunt it. Each verifier gets a canonical lowercase unique ID and its own `scratch/` plus parent-owned `artifacts/`. It receives only the candidate, the cited paths, the architecture facts needed to read them, the `FUNCTIONAL-BUGS.md` `Validation rules` block verbatim, the promotion procedure block above verbatim, the source/local execution boundary, the `confirmed` and `needs_validation` fingerprints, titles, and root causes (or claimed root causes) from `findings.json`, and the `confirmed`, `needs_validation`, and `rejected` branches of `bug-schema.json` copied verbatim. It must not receive another verifier's conclusion.

#### Bug-verifier prompt

```text
You did not write this candidate. Try to refute it from repository source and bounded
local evidence. Do not contact deployed endpoints or external/shared services. Run
target-controlled code only inside the approved OS-enforced sandbox: no external
network, empty allowlisted environment, read-only target and tools, scratch-only
writes, and explicit low resource and wall-clock limits. If any control is unavailable,
do not execute; derive the result from source or keep the exact missing capability as
a needs_validation blocker. Only trusted parent-side code may promote a predeclared
scratch-relative file, following the promotion procedure block included verbatim in
this prompt. You and target code never write retained artifacts.

1. Verify every trace and evidence file, positive line number, scope, and description.
2. Verify that the cited source really states the intended behavior. A preference,
   style, lint, naming, or performance opinion is not intended behavior: reject it.
3. Check that no other code path already handles the case.
4. For a proposed confirmed candidate, independently reproduce the wrong result when
   possible, or re-derive it step by step from source. Verify the trigger, impact,
   confidence, and proposed fix match only what the evidence establishes.
5. For a proposed needs_validation candidate, decide whether the blocker is genuinely
   outside source/local observation. If source refutes it, reject it. If the missing
   fact remains decisive, keep needs_validation with an exact local plan.
6. If the root cause duplicates a confirmed or needs_validation record in the security
   findings listed in this prompt, return rejected with a reason that names that
   security fingerprint.
7. Keep `security_relevant` and `security_note` honest; do not investigate security
   impact further.
8. Preserve the fingerprint for the same source-derived root cause.

Return exactly one JSON object and no surrounding prose:
{"decision": "confirmed|needs_validation|rejected", "record": { ... }}
where record exactly matches the decision's verdict branch of the schema included
in this prompt. A corrected record replaces the hunter's wording.
```

The parent checks that each verifier returned the same fingerprint unless it identified a genuinely different root cause, and keeps one final record per fingerprint. A security duplicate stays out of `findings.json`; security wins. A `security_relevant` bug stays in `bugs.json` and is never moved into `findings.json` silently. Discard a malformed or prose-wrapped verifier result without repairing it; re-run that candidate with a fresh verifier when the budget permits, otherwise apply the budget rule above.

## Output

The parent alone writes `<output-dir>/bugs.json`: a top-level array of the final `confirmed`, `needs_validation`, and `rejected` records, sorted lexicographically by `fingerprint`, with unique fingerprints. Then it validates it:

```sh
node <skill-dir>/validate-findings.cjs --bugs <output-dir>/bugs.json
```

Before Phase 6, the parent fixes only serialization and ordering errors the validator reports. A record that fails on content is discarded or sent to a fresh verifier, never edited; validator success proves format only, never that a bug is real. When every candidate from the launched hunters was validated and the validator passes, set `bug_round.status` to `complete` and `bug_round.incomplete_reason` to null. When the budget rule applied, keep `incomplete` with `bug_validation_budget_exhausted`; `bugs.json` still holds only validated records and must still pass the validator.

## Unhunted subsystems

`bug_round.status` set to `complete` means every candidate from the launched hunters was validated, not that every subsystem was hunted. The parent lists every subsystem that was not hunted, whether the hunting allowance could not reach it or its hunter result was discarded, with that reason, in one place per report file: the bug-round line in the `REPORT.md` coverage section and the introduction of `BUGS.md`.
