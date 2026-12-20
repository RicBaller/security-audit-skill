# Functional Bugs

#### When to use this file

Use this file only in the optional bug round, when `bug_round.enabled` is on. Never give it to security hunters and never use it for security candidates. The bug round looks for functional bugs: behavior that contradicts intended behavior the source itself states. Use `ATTACK-CLASSES.md` and the companion files for security hunting.

Split large targets by module, data flow, and lifecycle. Start with code that has tests, docs, or types that state what it should do.

## Core discipline (include in every bug-hunter prompt)

```
- Hunt functional bugs, not vulnerabilities. A bug is behavior that contradicts intended behavior the source states. Do not report style, lint, naming, performance preference, or "code smell" findings.
- Take intended behavior from the source: tests, docs, comments, types, names, schemas, specifications, and sibling code paths. Your own preference is not intended behavior. If the source does not say, do not report.
- Every bug needs a concrete trigger (`trigger.inputs`, `trigger.instructions`) and a wrong result, observed locally or derived step by step from the source (`trigger.observed_result`).
- Do not hunt for a security impact. If one is plausible, set `security_relevant: true` and give the reason in `security_note`, then stop. Do not build an exploit or investigate it further.
- Run code locally only under the sandbox and promotion rules in `SKILL.md`. Never contact deployed systems, production data, or live endpoints. If a control is missing, derive the result from source and say so.
- Rate `impact.score` as `low`, `medium`, or `high` by the effect on a normal user or caller: data loss or silent corruption is high, wrong output on common input is medium, rare or cosmetic effects are low.
```

## Error handling and data loss bug classes (subagent_type: `general`)

**Error handling and data loss**
An error is swallowed, mapped to success, retried without limit, or reported on the wrong path, so the caller continues with missing or partial results. Check ignored return values, broad `catch` blocks, cleanup that runs on only one branch, partial writes without rollback, truncation without notice, and overwrites that lose the previous value.

**Boundary values and edge cases**
Code is correct for typical input and wrong at the edges: empty, zero, one, maximum, negative, duplicate, unsorted, null, missing, very long, or non-ASCII values. Check off-by-one loop and slice bounds, inclusive versus exclusive ranges, empty-collection handling, time zones, month ends, leap days, and Unicode length or case rules.

## Calculation and state bug classes (subagent_type: `general`)

**Calculation, rounding, and unit errors**
Arithmetic or conversion gives a wrong value: floating-point money, rounding at the wrong step, integer division, overflow that wraps silently, mixed units (seconds and milliseconds, bytes and bits, percent and fraction), wrong operator precedence, or a formula that disagrees with its documented definition. Compare against test expectations and doc examples.

**State and lifecycle errors**
An object moves through states in a way its own rules forbid, or a state change leaves related data stale. Check initialization order, reset and reuse, partially applied transitions, cached values not invalidated, cleanup that skips a path, and flags that are set but never cleared. Compare against the stated state machine or lifecycle docs.

## Interaction and configuration bug classes (subagent_type: `general`)

**Concurrency errors without an attacker**
Ordinary parallel use produces wrong results: unsynchronized read-modify-write, lost updates, check-then-act gaps, duplicate or missed processing, wrong ordering, and shared mutable state across requests or threads. Require a realistic interleaving from normal use. Adversarial races belong to the security rounds.

**Caller and callee contract mismatches**
Two sides of an interface disagree: argument order, units, nullability, ownership, error convention, return shape, encoding, or default value. Check a function against its signature, docs, and tests, then against each caller. A mismatch needs both sides cited.

**Configuration defaults and fallback behavior**
A default, fallback, or missing setting produces behavior the docs or tests do not describe: a flag that is read but ignored, an environment variable with the wrong default, a fallback that hides a failure, a setting parsed with the wrong type, or two sources of the same setting with different precedence.

## Universal moves (apply across the above)

- Read the tests and docs for a module first, then look for inputs they do not cover. Untested edges are where bugs hide.
- Pick one function and run it mentally on empty, one, maximum, and invalid input. Then do the same for its callers.
- Compare duplicated logic: if two code paths do the same job, check that they agree.
- Follow one value through every conversion, cache, and storage step and check units and type at each one.

## Validation rules (apply before reporting ANY bug)

1. Cite the source that states the intended behavior (test, doc, type, comment, name, or spec) and put it in `intended_behavior`. A personal preference is not enough.
2. Give a concrete trigger in `trigger.inputs` and `trigger.instructions`, and a wrong result in `trigger.observed_result`, either observed locally or derived from the cited source lines.
3. Reject style, lint, naming, refactoring, performance-preference, and "code smell" reports. Confirm no other code path already handles the case.
4. If the bug could have a security consequence, set `security_relevant: true` with a reason in `security_note`. Do not investigate the security impact further.
5. Run code locally only under the sandbox and promotion rules in `SKILL.md`. If a control is missing, do not execute; derive the result from source and state that it was not run.
