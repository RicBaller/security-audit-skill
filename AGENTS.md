# AGENTS.md — repository index for coding agents

Read this first. It describes what every file does, how the parts depend on each other, and which edits must happen together. It is a map, not a replacement: the skill files are the source of truth, so cite them when you change behavior.

## 1. What this repository is

- A single **agent skill** named `security-audit` (upstream: `github.com/cloudflare/security-audit-skill`, MIT). It is installed into a coding agent with `npx skills add https://github.com/cloudflare/security-audit-skill --skill security-audit [--global]`.
- This is a fork. Own additions on top of upstream: the functional **bug round**, the **owner report** (Dutch report files), and extra attack points in `ATTACK-CLASSES.md` and `WEB-PROTOCOL-AND-AUTH.md`. Keep them when you merge upstream (§10).
- Prompt text (Markdown) that an agent loads and copies into sub-agent prompts, plus zero-dependency Node.js scripts that plan, merge, validate, and report.
- No build, no package.json, no dependencies. Node 18 or later, git, and Python 3 (one test). CI: `.github/workflows/tests.yml` (from upstream).
- Purpose of the skill: a defensive, source-first security audit with isolated sub-agents that produces machine-checked JSON plus derived Markdown reports. It never sends traffic to deployed systems.
- §4 and most of §3 describe the **six-phase audit** and the bug round. For the unit review and the diff review, `UNIT-REVIEW.md` and `DIFF-REVIEW.md` are the source of truth.

## 2. File index

All skill files live in `skills/security-audit/` (the folder layout is required by `npx skills add`; see commit `75be8dd`). The files table in the root `README.md` lists every skill file; this table groups them.

| File | Role | Loaded when |
|---|---|---|
| `README.md`, `CONTRIBUTING.md`, `SECURITY.md` (root) | Human overview, test commands, disclosure | Humans |
| `SKILL.md` | Entry point: `Choose a workflow`, operating modes, execution safety, six-phase setup, write isolation and the **only copy of the promotion procedure**, `run-metadata.json`, profiles, budget, severity anchors, six-phase overview, `bug_round` | Always when the skill triggers |
| `advise.cjs` | Reads a repository and advises the workflow and steps | Start of a full audit |
| `UNIT-REVIEW.md`, `unit-review/` | **Default full audit**: planner, merge, second check, cross-unit, entry, lifecycle, variant, chain and history steps, `final-report.cjs` | Full audit, unit review |
| `DIFF-REVIEW.md`, `diff-review/` | Review of one change: packet builder, reviewer rules, gate | Diff review |
| `DELEGATION.md`, `delegate/` | How to start agents when the harness cannot | Any full audit |
| `deps/` | Dependency check (OSV; sends data out after approval) | Unit review step |
| `THREAT-MODEL.md`, `ORG-CONTEXT-TEMPLATE.md`, `FRAMEWORK-DEFAULTS.md` + `.cjs` | Owner context and framework defaults for the packets | Any review |
| `prompt-parts.md` | The one source of each text that more than one prompt holds (`{{NAME}}`) | Put in prompts by the scripts |
| `RECONNAISSANCE.md` | Six-phase, Phase 1: recon prompts, `architecture.md`, **coverage-ledger contract** | Six-phase audit |
| `HUNTING.md` | Six-phase, Phase 2: hunter prompt, structured hunter result, critic waves | Six-phase audit |
| `VALIDATION-AND-REPORTING.md` | Six-phase, Phases 3-6; `BUGS.md` contents and the bug-round line | Six-phase audit |
| `ATTACK-CLASSES.md`, 10 companions (§7), `attack-classes.cjs` | Attack classes; the script selects sections for a packet by their `Signals:` lines | Every workflow |
| `report-schema.json`, `validate-findings.cjs` | Contract and validator of the six-phase `findings.json`; `--bugs` validates `bugs.json` | Phases 4-5, bug round |
| `validate-coverage-ledger.cjs` | Validator of `coverage-ledger.json` | Six-phase audit |
| `BUG-ROUND.md` | **Own.** Optional functional bug round, after either full audit | Only when the user asks for it |
| `FUNCTIONAL-BUGS.md`, `bug-schema.json` | **Own.** Bug classes for the bug hunters; contract of `bugs.json` | Bug round |
| `WORKFLOW-ROUND.md`, `workflow-schema.json` | **Own.** Optional workflow round (implicit workflows), after either full audit and before the bug round; contract of `workflows.json`. Not measured yet | Only when the user asks for it |
| `bench/workflows/` (root) | **Own.** Test app, answer key, and scorer for the workflow round. Never show this directory to the agents that are measured | Development |
| `OWNER-REPORT.md`, `owner-report.cjs` | **Own.** Writes and checks `REPORT.md`, `FINDINGS-DETAIL.md`, `NEEDS-VALIDATION.md`, `BUGS.md`, `WORKFLOWS.md` in the owner's Dutch format, from `final.json` or the six-phase `findings.json` | Last step, when the user has a report format |
| `safe-open.cjs`, `safe-git.cjs`, `target-files.cjs` | Shared helpers of the scripts | - |
| `*.test.cjs`, `delegate/omp-source.test.py` | Tests (§6) | Development |

Local-only, untracked: `.remember/` (agent memory plugin state; not part of the skill).

## 3. Execution model

### Modes (`SKILL.md` → Choose a workflow, Operating modes)
- **Guidance mode** (default): security questions, focused reviews, triage. No output dir, no artifacts.
- **Full audit mode**, two workflows:
  - **Unit review** (default): one read-only reviewer per unit of about 12 files, then the merge, the second check, and further passes. Executes no code. Result: `$OUT/final.json` and `$OUT/FINAL-REPORT.md`. No phases, ledger, or `run-metadata.json`.
  - **Six-phase audit**: only for reproduction in a sandbox, a coverage ledger, or independent verification of each record. The rest of this section describes it.
- **Diff review mode**: one change, one agent, a gate script.
- **Threat model draft**: writes one `THREAT-MODEL.md`.
- Optional after either full audit, in this order: the workflow round, the bug round, the owner report.

### Roles (agent-neutral terminology)
- **Parent**: coordinator; *sole writer* of shared run files.
- **Task tool**: the platform's sub-agent mechanism.
- **`research` agent**: read-only source exploration/verification (recon, critics, Phase 5 verifiers).
- **`general` agent**: broad investigation + bounded sandboxed execution (hunters, Phase 3 verifiers).
- `subagent_type:` in a heading names which of these two roles runs that block.

### Phases
| # | Name | Who | Output |
|---|---|---|---|
| 1 | Reconnaissance | Parent + parallel `research` agents 1a (product/stack/local build), 1b (principals/authority/controls), 1c (entry surfaces/copies/sinks), 1d (local execution + sandbox/promotion capability), + focused extras | `run-metadata.json`, `architecture.md`, `coverage-ledger.json` |
| 2 | Coverage-led hunting waves | `general` hunters per ledger units; one fresh `research` post-wave critic per wave; a distinct final-clean critic (`standard`/`deep`) | Ledger updates; candidate set |
| 3 | Candidate validation | Fresh `general` verifier per unique fingerprint (never the hunter) | Decision `confirmed`/`needs_validation`/`rejected` per candidate |
| 4 | Structured output | Parent | `findings.json` (sorted by fingerprint), both validators pass |
| 5 | Independent record verification | Fresh `research` verifier per final `confirmed` and `needs_validation` record; material replacements get yet another fresh verifier | `verified` or replacement; validators rerun |
| 6 | Target-neutral reporting | Parent | `REPORT.md`, `FINDINGS-DETAIL.md` (confirmed medium/high/critical only), `NEEDS-VALIDATION.md` |

Optional **bug round** (`BUG-ROUND.md`). After a unit review: read-only agents, state in `$OUT/bug-round.json`, output `$OUT/bugs.json` (`After a unit review`). In a six-phase audit (only when `run-metadata.json.bug_round.enabled`): runs after Phase 5 and before Phase 6 without renumbering phases. Fresh `general` bug hunters per subsystem, fresh `general` verifier per unique candidate, output `bugs.json`. Own budget (`bug_round.budget`, ~30% reserved for verifiers), additional to and not counted in `budget`, never draws on security reserves. Skipped when `run_status` is `incomplete` after Phase 5. Phase 6 then also writes `BUGS.md` and a bug-round line in `REPORT.md`.

Terminal states (exactly two): (a) all Phase 6 artifacts written and both validators pass (with the bug round on and not `skipped`, `validate-findings.cjs --bugs` must pass too), or (b) `run_status: "incomplete"` with exact `incomplete_reason`, disclosed in the report. Never stop mid-phase.

### Profiles (`SKILL.md` → Run profiles)
- `quick`: units coarsened to surface × boundary × attack class with subsystem fixed to `profile/quick/all-in-scope-subsystems`; exactly one hunter wave + one final critic; critic findings become `deferred` with reason `quick_profile_final_critic`; Phase 3 and 5 merged (one verifier per candidate).
- `standard` (default): as written.
- `deep`: split per subsystem and lifecycle mode; critic waves until clean; separate Phase 3/5 verifiers; `prior_covered_same_source` units get a second pass.
- Scoped run: only in-scope units assigned; everything else `out_of_scope` (never `covered`). Scoped/quick/budget-limited/incomplete runs must call themselves partial.
- Profiles change breadth, never the evidence bar.

### Budget (max total agent invocations, `run-metadata.json.budget`)
Before any recon agent: reserve 4 recon calls + critic(s) (quick: 1; standard/deep: 1 post-wave + 1 final-clean) + ≥1 verifier. Per wave: reserve post-wave critic + final-clean critic + validation reserve (~1–2 agents per expected candidate, or 30% of balance after critics). Hunters never spend reserves.

Fixed reason strings (use verbatim):
| String | Used as | Meaning |
|---|---|---|
| `budget_cannot_fund_reconnaissance_and_reserves` | `incomplete_reason` | Pre-recon gate failed; no agent launched |
| `budget_cannot_reserve_critics_and_validation` | ledger `unresolved` reason for `deferred` | Wave/focused recon could not be funded |
| `critic_budget_exhausted` | `incomplete_reason` | Final-critic reserve consumed |
| `validation_budget_exhausted` | `incomplete_reason` | Not every candidate could be validated; validate in fingerprint order, rest stays ledger `candidate` |
| `quick_profile_final_critic` | ledger `unresolved` reason for `deferred` | Quick-profile critic output |
| `bug_validation_budget_exhausted` | `bug_round.incomplete_reason` | Not every bug candidate could be validated; validate in fingerprint order, unvalidated candidates stay out of `bugs.json`; does not make the security run incomplete |
| `security_run_incomplete` | `bug_round.incomplete_reason` | `run_status` was `incomplete` after Phase 5; bug round `skipped`, nothing launched |

### Run directory
Default `~/security-audit-skill/<repo-name>/run-<N>` (next unused N). Inside the target only if the user picks it *and* VCS ignores the whole directory. Never `/tmp` or `$HOME` as writable fallback.
```
<output-dir>/
  run-metadata.json  architecture.md  coverage-ledger.json  findings.json      # parent only
  REPORT.md  FINDINGS-DETAIL.md  NEEDS-VALIDATION.md                          # parent only
  bugs.json  BUGS.md                                                          # parent only; bug round only
  agents/<agent-id>/scratch/      # agent + sandboxed target code write here only
  agents/<agent-id>/artifacts/    # parent-owned; only trusted promotion code writes
```
Agent ID: `^[a-z0-9][a-z0-9_-]{0,63}$`, lowercase, not `con|prn|aux|nul|com1-9|lpt1-9`.

`run-metadata.json` (no validator, no schema) minimum fields: `run_id`, `repo`, `target`, `source_ref`, `profile`, `scope_paths`, `budget` (null if unset), `execution_policy: "sandboxed-source-and-local-only"`, selected companion files, prior-run paths, shared-file owners, `bug_round` (default `{"enabled": false}`; enabled: `budget`, `subsystems`, `status` ∈ `planned|complete|incomplete|skipped`, `incomplete_reason`, `unhunted` `[{subsystem, reason}]`), `run_status` (`in_progress` → `complete` | `incomplete` + `incomplete_reason`).

### Safety rules (apply in both modes)
Target-controlled code runs only in an OS-enforced sandbox with: no external network (isolated loopback only), empty allowlisted env with scratch-local HOME/tmp/caches, read-only target + toolchain, scratch-only writes, explicit low CPU/memory/process/file-size/disk/wall-clock limits. Any control missing → do not execute; record `needs_validation` with the exact blocker. No dependency installs/fetches, no deployed endpoints, real credentials, shared services, publishing, paid quota, or availability testing. Record only allowlisted env var names/safe values; never capture ambient env.

**Artifact promotion procedure** (11 steps, descriptor-based, no-follow, regular file, link count 1, per-file + cumulative byte limits, exclusive create, never glob/recursive copy). The only copy is `SKILL.md` → Promotion procedure; `HUNTING.md`, `VALIDATION-AND-REPORTING.md`, and `BUG-ROUND.md` refer to it.

## 4. Data contracts

### 4.1 Coverage ledger unit (`coverage-ledger.json` = top-level array, sorted by `coverage_id`)
Required fields (validator `REQUIRED_FIELDS`): `coverage_id`, `canonical_refs`, `surface`, `boundary`, `subsystem`, `attack_class`, `starting_paths` (nonempty, repo-relative), `ordinary_attack_class_block` (string or null), `selected_companion_blocks`, `excluded_blocks` (`[{block, reason}]`, disjoint from selected), `prior_status`, `attempts`, `wave` (int ≥1), `status`, `agent_id`, `reviewed_paths`, `local_checks`, `result_fingerprints`, `unresolved`. Optional pair: `lifecycle` + `canonical_refs.lifecycle` (both or neither). Extra bookkeeping fields allowed (e.g. hunter `hardening` notes).

`canonical_refs` has exactly `surface`, `boundary`, `subsystem`, `attack_class` (+ `lifecycle`). Each ref: NFC, valid scalars, visible, no control/format/separator/default-ignorable chars, no surrounding whitespace, ≤1024 chars.
Attack-class refs are `FILE.md#<exact bold class name or heading text before any parenthetical>`, e.g. `ATTACK-CLASSES.md#Access control`, `AI-AND-LLM.md#Core discipline`. Not slugged, not lowercased.

`coverage_id` = each ref UTF-8 → RFC 3986 percent-encoding (only `A-Za-z0-9-._~` unescaped, uppercase `%HH`), joined with `::` in order surface, boundary, subsystem, attack_class[, lifecycle]. No wave/agent/verdict/severity/line in refs.

`prior_status`: `new` (new surface, prior ledgers exist) | `none` (no compatible prior ledger) | `prior_confirmed_same_source` | `prior_confirmed_changed_source` | `prior_needs_validation` | `prior_deferred` | `prior_blocked` | `prior_out_of_scope` | `prior_covered_same_source` | `prior_covered_changed_source` | `prior_rejected_claim_changed`.

State table (enforced by `validateStateInvariants`):
| `status` | `agent_id` | `reviewed_paths` + `local_checks` | `result_fingerprints` | `unresolved` |
|---|---|---|---|---|
| `planned` | null | empty | empty | empty |
| `not_applicable` / `out_of_scope` / `deferred` | null | empty | empty | nonempty reason |
| `in_progress` | owner | empty | empty | empty |
| `blocked` | owner | both nonempty | empty | nonempty |
| `covered` | owner | both nonempty | empty | empty |
| `candidate` | owner | both nonempty | nonempty | optional |

Check object (`local_checks[]`): `{agent_id, reviewed_paths (nonempty), invariant, method: "source"|"local", result, artifact}`. `source` → `artifact: null`; `local` → path under `agents/<check.agent_id>/artifacts/…`. Unit `reviewed_paths` must equal the union of check `reviewed_paths`. Checks by hunter and verifier coexist; the unit `agent_id` stays the assignment owner.

`attempts[]` (append-only archive on critic reassignment): fields `wave, status (covered|candidate|blocked), agent_id, reviewed_paths, local_checks, result_fingerprints, unresolved, reassignment_reason`; same state invariants; waves strictly increasing and < current `wave`; every attempt and the live unit have distinct owners; archived owners' checks and artifacts may not reappear later.

Carried prior records: seeded `planned` unit; the Phase 3 verifier that re-checks it becomes owner, its re-check is the first check, unit moves to `candidate` with the carried fingerprint.

### 4.2 Hunter result (`HUNTING.md` → Structured hunter result)
One JSON object: `units[]` (`coverage_id`, `disposition: covered|candidate|blocked`, `reviewed_paths`, `checks[]`, `candidate_fingerprints`, `unresolved`), `candidates[]` (schema branch with `proposed_verdict` instead of `verdict`; only `confirmed` or `needs_validation`), `hardening[]`, `uncovered[]` (`surface, boundary, subsystem, attack_class, starting_paths, reason`). Every assigned ID exactly once. Malformed → unit back to `planned`.

### 4.3 Coverage critic (`HUNTING.md` → Coverage-critic waves)
`{missing_units[] (surface, boundary, subsystem, attack_class, starting_paths, selected_companion_blocks, excluded_blocks, reason), reassign_ids[], resolved_prior_leads[] (fingerprints), stop: bool}`. Parent decides the loop; `stop` is advisory.

### 4.4 Verifier outputs
- Phase 3: `{"decision": "confirmed|needs_validation|rejected", "record": {...}}` — record matches that schema branch.
- Phase 5: `{"decision":"verified","fingerprint":"..."}` or `{"decision":"replace","reason":"...","record":{...}}`. A replacement that strengthens the verdict or materially changes root cause, trace, execution input/observed result, impact, or severity needs another fresh verifier (who did not hunt, do Phase 3, or propose it). No budget/independence → remove record, ledger keeps unresolved candidate, run incomplete.
- Malformed or prose-wrapped results are discarded, never repaired.

### 4.5 `findings.json` (`report-schema.json`, `additionalProperties: false` everywhere)
Top-level array, sorted lexicographically by `fingerprint`, fingerprints unique, pattern `^[A-Za-z0-9][A-Za-z0-9._:/@+-]*$` (no line/wave/agent/severity/verdict).

| Field | `confirmed` | `needs_validation` | `rejected` |
|---|---|---|---|
| `verdict`, `fingerprint`, `title`, `description`, `trace`, `evidence` | req | req | req |
| `root_cause`, `intended_behavior`, `conditions`, `execution`, `remediation`, `severity`, `confidence` | req | forbidden | forbidden |
| `claimed_root_cause` | forbidden | req | req |
| `blockers` (≥1), `validation_plan` (`local` and/or `deployment`, ≥1 visible) | forbidden | req | forbidden |
| `reason` | forbidden | forbidden | req |

Sub-shapes: `trace[] {kind: entrypoint|propagation|sink, file, line ≥1, scope, description}` (multi-entry: first `entrypoint`, last `sink`, middle `propagation`; single entry: `entrypoint` or `sink`); `evidence[] {file, line, description}`; `conditions[] {kind ∈ authentication_level, authorization_role, user_interaction, system_configuration, network_routing, environmental_dependency, data_state, timing_dependency, third_party_dependency; description}` (may be empty); `execution {attacker_perspective, payloads[≥1, strings, exact], instructions[≥1], observed_result}`; `remediation {strategy, code_changes?[{file_name, fixed_code}]}`; `severity {likelihood{score,reason}, impact{score,reason}, overall_severity}` with scores `informational|low|medium|high|critical` and `overall_severity ≤ impact.score`; `confidence {score: low|medium|high, reason}`. All prose fields need a visible character. All `file`/`file_name` values must be safe repo-relative paths.

Severity anchors (`SKILL.md` → Separate priority from certainty): critical = unauthenticated RCE / full data store / arbitrary account takeover; high = full defeat of an explicit control with real consequences; medium = real violation with limited blast radius; low = non-secret internals or high effort/low gain; informational = minimal, mainly a prerequisite.

### 4.6 `bugs.json` (`bug-schema.json`, `additionalProperties: false` everywhere)
Optional, bug round only. Top-level array sorted lexicographically by `fingerprint`, unique, pattern `^bug:[A-Za-z0-9][A-Za-z0-9._:/@+-]*$` (the `bug:` prefix marks bug fingerprints; the findings pattern does not exclude `bug:`, so the prefix alone does not keep the two files apart). Same keyword subset, sub-shapes (`trace`, `evidence`, `remediation`, `confidence`) and path/visibility rules as `findings.json`. Bug records never change `findings.json`, verdicts, or severities.

| Field | `confirmed` | `needs_validation` | `rejected` |
|---|---|---|---|
| `verdict`, `fingerprint`, `title`, `description`, `subsystem`, `trace`, `evidence`, `security_relevant` | req | req | req |
| `root_cause`, `intended_behavior`, `trigger {inputs[≥1], instructions[≥1], observed_result}`, `impact {score ∈ low|medium|high, reason}`, `confidence`, `remediation` | req | forbidden | forbidden |
| `claimed_root_cause` | forbidden | req | req |
| `blockers` (≥1), `validation_plan {local}` (local only, no `deployment`) | forbidden | req | forbidden |
| `reason` | forbidden | forbidden | req |
| `security_note` | req iff `security_relevant: true`, else forbidden | same | same |

Impact scale is `low|medium|high` (no likelihood, no `overall_severity`).

### 4.7 `workflows.json` (`workflow-schema.json`, `additionalProperties: false` everywhere)
Optional, workflow round only. Top-level array sorted by `fingerprint`, unique, pattern `^workflow:…`. Always: `verdict`, `fingerprint`, `title`, `description`, `subsystem`, `trace`, `evidence`, `security_relevant` (+ `security_note` iff true).

| Verdict | Extra fields |
|---|---|
| `decision_needed` | `starter {kind, file, line}`, `side_effects`, `reversal`, `disruption`, `announcement_search`, `impact {score, reason}`, `question`; optional `owner_answer`, only `bedoeld…` |
| `contradicts_intent` | the same without `question`, plus `stated_intent {file, line, description}` or an `owner_answer` that starts with `onbedoeld`; optional `bug` (a `bug:` fingerprint) |
| `needs_validation` | `blockers`, `validation_plan` (`local` and/or `deployment`); optional `owner_answer` |
| `rejected` | `reason` |

State: `workflow-round.json` (`enabled`, `depth` `standard|deep`, `status`, `incomplete_reason`, `subsystems`, `unhunted`, `not_selected` `[{name, at}]`). The limit of 25 chains holds for `standard`; `deep` has none.

## 5. Validators

Usage (exit 0 = `PASS: N … valid` on stdout; exit 1 = `ERROR:` lines + `FAIL: N validation error(s)` on stderr):
```sh
node skills/security-audit/validate-findings.cjs [--repo <checkout>] <output-dir>/findings.json
node skills/security-audit/validate-findings.cjs --bugs [--repo <checkout>] <output-dir>/bugs.json
node skills/security-audit/validate-findings.cjs --workflows [--repo <checkout>] <output-dir>/workflows.json
node skills/security-audit/validate-coverage-ledger.cjs <output-dir>/coverage-ledger.json [--repo <checkout>] [--findings <findings.json>] [--parent <agent-id>]
node skills/security-audit/owner-report.cjs --out <audit dir> --check   # the owner report files agree; exit 2 on bad input
```
The validators check six-phase files, `bugs.json`, and `workflows.json`. The `findings.json` of a unit review is an object that `unit-review/merge-units.cjs` checks itself.

Shared input hardening (both): open with `O_RDONLY|O_NOFOLLOW|O_NONBLOCK` (through `safe-open.cjs`; `--unsafe-open` allows a weaker check), reject symlinks/FIFOs/non-regular files, 5 MiB cap enforced on stat and while reading, strict UTF-8 (`TextDecoder` fatal), textual preflight before `JSON.parse`, generic messages for syntax errors, diagnostic strings escaped and clipped to 256 chars, error output capped at 100. Safe repo-relative path = non-empty, valid scalars, no surrounding whitespace, no control/format/separator/default-ignorable chars, no `\` or `:`, not absolute/`~`/drive-letter, no empty/`.`/`..` segment, no segment ending in space or dot, no Windows reserved names (`con`, `prn`, `aux`, `nul`, `clock$`, `conin$`, `conout$`, `com1-9`/`¹²³`, `lpt1-9`/`¹²³`, with or without extension).

`validate-findings.cjs`:
- Interprets `report-schema.json` itself (loaded from `__dirname`); only these keywords are allowed: `$comment, additionalProperties (boolean), const, description, enum, items, minimum, minItems, minLength, oneOf, pattern, properties, required, type, uniqueItems, visibleContent` (custom: string must contain a visible char + valid scalars). Adding any other keyword to the schema makes the validator refuse to load it.
- `oneOf` must match exactly one branch; on zero matches, errors from the branch whose `const` discriminator (`verdict`) matches are shown.
- `uniqueItems` uses canonical key (sorted object keys), bounded at 1 MiB per key and 5 MiB per set.
- Limits: 5 MiB, nesting 64, **every** array ≤ 1,000 items (not only top level), cyclic/repeated references rejected.
- Semantic checks (`collectFindingSemanticErrors`): duplicate/unsorted fingerprints, positive lines, safe paths in `trace`/`evidence`/`code_changes`, trace kind ordering, forbidden fields per verdict, visible `observed_result` and `remediation.strategy`, `overall_severity ≤ impact`, `validation_plan` has a visible plan.
- Exports: `LIMITS, PATH_FORBIDDEN_CHARACTER, UNSAFE_DIAGNOSTIC_CHARACTER, VISIBLE_CONTENT, WINDOWS_RESERVED_COMPONENT, collect, collectFindingSemanticErrors, collectSchemaErrors, hasVisibleProse, isSafeRelativeSourcePath, validateDocument`.
- `--bugs` switches to `bug-schema.json` (`validateDocument(document, schema, repoRoot = null, { kind: "bugs" })`) and `collectBugSemanticErrors` (sorted/unique `bug:` fingerprints, positive lines, safe paths, trace order, per-verdict forbidden fields, `security_relevant` ↔ `security_note`, visible prose). Shared checks live in `collectRecordSemanticErrors`. Exports additionally include `collectBugSemanticErrors`.

`validate-coverage-ledger.cjs`:
- Hand-written (no schema file). Limits: 5 MiB, ≤10,000 units, nested collections ≤1,000 entries, objects ≤1,000 fields, nesting 64, ≤500,000 values (text preflight and parsed document), free text ≤4,096 chars, canonical ref ≤1,024, `coverage_id` ≤65,536.
- Checks: required fields, canonical refs and recomputed `coverage_id`, duplicate ID vs. "canonical identity collision" (same ID, different semantic fields), one semantic tuple (`surface, boundary, subsystem, attack_class, lifecycle`) with two IDs, lexicographic order, safe paths, fingerprint pattern, block map (selected ∩ excluded = ∅, unique), enum values, state table, check ownership/artifacts, reviewed-path union, attempts archive rules.
- Always checks that block names exist in the skill files and that local-check artifacts exist next to the ledger. Only with options: paths in the target (`--repo`), consistency with `findings.json` (`--findings`), no parent-owned unit (`--parent`). Never checks `run-metadata.json`.
- Exports: `LIMITS, PATH_FORBIDDEN_CHARACTER, UNSAFE_DIAGNOSTIC_CHARACTER, VISIBLE_CONTENT, WINDOWS_RESERVED_COMPONENT, canonicalCoverageId, crossChecks, encodeCanonicalRef, hasVisibleProse, isSafeAgentId, isSafeRelativePath, preflightJsonText, readFileWithinLimit, safeQuote, validateDocument`.

Validator success proves format and ledger consistency only, never that a finding is true.

## 6. Tests

```sh
(
export GIT_CONFIG_GLOBAL="$(mktemp)" GIT_CONFIG_NOSYSTEM=1
node .github/check-chars.cjs   # after git add
node --test skills/security-audit/*.test.cjs
python3 -B skills/security-audit/delegate/omp-source.test.py
node --test skills/security-audit/diff-review/*.test.cjs skills/security-audit/unit-review/*.test.cjs
node --test skills/security-audit/deps/*.test.cjs skills/security-audit/delegate/*.test.cjs
python3 -B bench/workflows/test_score.py
)
```
Built-in `node:test` + `node:assert/strict`; CLI tests use `spawnSync` with 5 s (15 s hostile) timeouts and temp dirs under `os.tmpdir()`. Symlink/FIFO tests skip on Windows; CLI tests skip if `O_NOFOLLOW`/`O_NONBLOCK` are unavailable. Fixtures are built inline (`confirmed()`, `producerShapedFindings()`, `unit()` helpers). The parity test `keeps shared helpers aligned with the coverage-ledger validator` asserts both validators share identical `VISIBLE_CONTENT`, `PATH_FORBIDDEN_CHARACTER`, `WINDOWS_RESERVED_COMPONENT`, `UNSAFE_DIAGNOSTIC_CHARACTER`, the shared `LIMITS` keys (`inputBytes`, `nestingDepth`, `validationErrors`) and the same path verdicts on a corpus. `attack-classes.test.cjs` checks the `Signals:` lines, the byte caps, and that no text of `prompt-parts.md` is copied into another file. `owner-report.test.cjs` builds its input with the real `final-report.cjs`, so a change of the `final.json` contract in a merge shows there.

## 7. Companion catalog

Every companion has the same skeleton, in this order: `# Title` → `#### When to use this file` (selection trigger + "use alongside ATTACK-CLASSES.md") → `## Core discipline (include in every agent prompt for this domain)` (fenced) → several `## <Group> attack classes (subagent_type: \`general\`)` with `**Bold class name**` + one paragraph each → `## Universal moves (apply across the above)` → `## Validation rules (apply before reporting ANY finding here)` (numbered). Hunters receive Core discipline + chosen classes + Universal moves + Validation rules verbatim.

`ATTACK-CLASSES.md` ordinary blocks (self-contained, no companion sections): **Injection**, **Access control**, **Resource and file handling**, **Cryptography and secrets**, **Business logic**, **Feature abuse and data leakage**, **Chained vulnerabilities and trust boundaries**, **Wildcard**, **Obvious things**.

| Companion | Class groups → classes |
|---|---|
| `MEMORY-SAFETY-AND-BINARY.md` | Bounds/integer/representation: Out-of-bounds read or write; Integer overflow, underflow, truncation, and signedness; Unit and pointer-depth confusion; Uninitialized or partially initialized data · Lifetime/type/concurrency: Use-after-free, stale view, and double free; Type confusion and invalid downcast; Reference-count and ownership races; Shared-state races and TOCTOU; Lock-order, deadlock, and starvation · FFI/ABI: Pointer-length and ownership contract mismatch; Layout, alignment, and enum disagreement; Unwind, exception, and thread-affinity violations · Binary loading/runtime: Library, plugin, and executable search-order trust; Missing artifact identity or signature binding; Malformed binary metadata and relocation handling; JIT and generated-code consistency; Unload, reload, and teardown safety · Kernel/privileged: User-copy bounds and repeated reads; Privileged object lifecycle and dispatch consistency; Under-authorized powerful interfaces |
| `AI-AND-LLM.md` | Context/retrieval/memory: Indirect injection through retrieved or ingested content; Cross-session or cross-tenant context bleed; Persistent memory poisoning; Prompt role and provenance confusion · Tool/action: Tool-argument injection into a downstream sink; Excessive agency and confused-deputy authority; Action-confirmation and approval binding; Tool-schema and dispatcher disagreement; Unbounded delegated action loops · MCP/sub-agent: Sub-agent and MCP trust inheritance; MCP server and tool identity confusion; MCP metadata and schema as policy · Output/disclosure: Insecure output rendering; Sensitive context extraction |
| `WEB-PROTOCOL-AND-AUTH.md` | HTTP framing/cache: Request framing and desynchronization; Web cache poisoning through unkeyed input; Cache deception and private-response caching; Host and forwarded-header trust; Response-header injection · Browser session: Ordinary CSRF; Session fixation and invalidation; Cookie scope and transport · Federated identity (establish AS vs. RP role first): JWT verification and claim binding; OAuth/OIDC request and callback binding; SAML signed-object and assertion binding · MFA/passkey/account transition: MFA enrollment and assurance downgrade; Step-up binding and bypass; WebAuthn and passkey verification; Account linking and identity collision; Password reset and broader recovery · API key/mTLS: API-key scope and resource binding; API-key exposure and unsafe transport; mTLS peer and application-identity confusion; Certificate lifecycle fallback |
| `CLIENT-SIDE.md` | DOM/object state: DOM-based XSS; DOM clobbering; Prototype pollution and gadget chain · Cross-origin messaging/network: `postMessage` origin and source trust; Cross-site WebSocket request use; Credentialed CORS trust · Service worker/storage: Service-worker registration and scope takeover; Service-worker cache and identity confusion; Browser-storage disclosure and stale authorization; Cross-context storage and broadcast confusion · Cross-site leaks: XS-Leaks and cross-origin state oracles; Window and opener state disclosure · UI redress/navigation: Clickjacking; Client-side navigation confusion |
| `SUPPLY-CHAIN-AND-RELEASE.md` | Dependency/build input: Dependency source and namespace confusion; Mutable and unbound build inputs; Generated-source and codegen provenance gaps; Build-context inclusion · CI/automation: Untrusted code in a privileged workflow; Workflow command and expression confusion; Cache, artifact, and workspace trust mixing; Automation identity overreach · Release/update: Build-to-promotion substitution; Release authorization and signing-policy gaps; Update metadata and rollback confusion; Plugin and extension trust expansion |
| `CLOUD-AND-DEPLOYMENT.md` | Workload identity/IAM: Workload identity overreach; Cross-account or cross-tenant role confusion; Application authorization delegated to cloud metadata · Ingress/network/control plane: Unexpected service or management-plane reachability; Trusted-proxy and mesh identity bypass; Metadata and internal-service reachability · Container/orchestration: Host or control-plane capability exposure; Admission and policy path inconsistency; Namespace and label trust confusion · Config/secret lifecycle: Security-control precedence drift; Secret exposure across workload boundaries; Credential renewal and outage fallback · Managed storage/events/edge: Object and signed-URL policy confusion; Event-source identity confusion; Edge/runtime boundary mismatch |
| `PROTOCOLS-RPC-AND-MESSAGING.md` | Framing/schema: Message boundary and canonicalization disagreement; Union, enum, and default confusion; Envelope and payload identity mismatch · RPC identity/authz: Interceptor and method-path inconsistency; Peer identity to application-principal confusion; Per-item and streaming authorization gaps; Callback and reply-correlation confusion · Broker/queue isolation: Topic, routing-key, and subscription scope gaps; Dead-letter, retry, and diagnostic disclosure; Untrusted producer treated as control plane · Replay/ordering/transactions: Duplicate delivery and idempotency gaps; Out-of-order and stale message acceptance; Acknowledgment/commit ordering defects; Partial multi-consumer transitions |
| `RESOURCE-EXHAUSTION-AND-AVAILABILITY.md` | Computational amplification: Superlinear parsing, matching, or evaluation; Decompression and representation amplification; Database and downstream query amplification · Accumulation: Unbounded buffering and cardinality; File descriptor, handle, and temporary-resource leaks; Detached work after cancellation · Quota/scheduling: Pre-authentication work imbalance; Quota-accounting scope and reset gaps; Worker, pool, and priority starvation · Failure/recovery: Reachable fatal error or deadlock; Retry storm and fail-open amplification; Poison-record and head-of-line blocking; Unsafe recovery and capacity rollback |
| `DATA-ISOLATION-AND-LIFECYCLE.md` | Tenant/object isolation: Missing tenant or owner enforcement; Composite-key and namespace collision; Policy and query disagreement; Blob and signed-reference overreach · Derived data/disclosure: Search, cache, and index ACL drift; Analytics, logs, traces, and diagnostics as alternate readers; Enumeration and aggregate oracles · Export/backup/restore/migration: Export and backup scope expansion; Import and restore authority expansion; Migration default and ownership confusion; Backup and replication boundary drift · Deletion/revocation/lifecycle: Soft-delete and tombstone bypass; Stale authorization and derived copy use; Retention and queued-work overrun; Restore reintroduces invalid state |
| `DESKTOP-MOBILE-AND-LOCAL-IPC.md` | Deep link/callback/navigation: Custom-scheme and deep-link ambiguity; App and account handoff confusion; File-open and intent authority confusion · Webview/native bridge: Navigation-origin to bridge confusion; Over-broad native bridge capabilities; Webview file and universal access · Local IPC/exported components: IPC peer-authentication gaps; Claimed principal versus channel identity; Exported service, activity, receiver, or provider overreach; IPC lifecycle and correlation confusion · Privileged helper/local file: Privileged helper as confused deputy; Install, update, and repair path trust; Local file ownership and TOCTOU; Credential-store and local-secret boundary mismatch · App state/device lifecycle: Account switch, logout, and device restore leakage; Pending-action and user-presence confusion |

## 8. Edit-coupling map (change these together)

Nothing below is enforced by tests unless stated. Grep before you finish.

1. **Promotion procedure**: one copy, in `SKILL.md`. Never copy it into another file; refer to `SKILL.md#promotion-procedure`.
2. **Findings contract**: `report-schema.json` ↔ `collectFindingSemanticErrors` in `validate-findings.cjs` ↔ field lists in `VALIDATION-AND-REPORTING.md` Phase 4 ↔ `proposed_verdict` field lists in `HUNTING.md` ↔ fixtures in `validate-findings.test.cjs`. New schema keywords must also be added to `SUPPORTED_KEYWORDS` and `validate()`.
3. **Ledger contract**: unit example + state table + `prior_status` list in `RECONNAISSANCE.md` ↔ `REQUIRED_FIELDS`, `STATUSES`, `PRIOR_STATUSES`, `ATTEMPT_FIELDS`, `validateStateInvariants` in `validate-coverage-ledger.cjs` ↔ hunter result rules in `HUNTING.md` ↔ `SKILL.md` prior-run rules.
4. **Shared validator helpers**: regexes and shared `LIMITS` must stay identical in both validators (tested by the parity test).
5. **Limits stated in prose**: `RECONNAISSANCE.md` (ledger: 5 MiB, 64, 10,000 units, 1,000 nested entries, 500,000 values, 100 errors) and `VALIDATION-AND-REPORTING.md` Phase 4 (findings: 5 MiB, "1,000 top-level findings", 64, 100) ↔ `LIMITS` in code. Note the prose undersells the findings limit: code caps every array at 1,000.
6. **Attack-class names are IDs**: renaming a bold class name or companion heading changes `FILE.md#Name` refs and therefore `coverage_id`s; prior runs then stop matching. Treat names as stable API.
7. **New companion file**: follow the skeleton in §7, add the `Path signals:` and `Signals:` lines and a byte cap in `COMPANION_LIMITS` (`attack-classes.cjs`), add a pointer in `ATTACK-CLASSES.md`, a row in the root `README.md` files table, and keep `subagent_type` headings.
8. **Agent ID rule** appears in `SKILL.md`, `RECONNAISSANCE.md`, and as `AGENT_ID_PATTERN` + `WINDOWS_RESERVED_AGENT_ID` in the ledger validator.
9. **Fingerprint pattern** appears in `HUNTING.md` candidate gate, `report-schema.json` (three times), `bug-schema.json` (three times, `^bug:`-prefixed pattern), and `FINGERPRINT_PATTERN` in the ledger validator.
10. **Security reason strings** in §3 (the first five) appear in `SKILL.md`, `RECONNAISSANCE.md`, `HUNTING.md`; keep spelling identical.
11. **Phase names/outputs**: README "What it does" + files table ↔ `SKILL.md` workflow ↔ phase files.
12. **Bugs contract**: `bug-schema.json` ↔ `collectBugSemanticErrors` in `validate-findings.cjs` ↔ field lists in `BUG-ROUND.md` and Phase 6 `BUGS.md` in `VALIDATION-AND-REPORTING.md` ↔ bug tests in `validate-findings.test.cjs`.
13. **`FUNCTIONAL-BUGS.md` is never referenced from `ATTACK-CLASSES.md`** and is not a companion (no selection trigger); only `BUG-ROUND.md` loads it.
14. **Bug-round reason strings and `bug_round` fields**: the reason strings `bug_validation_budget_exhausted` and `security_run_incomplete` appear in `BUG-ROUND.md` (and §3 here); the `bug_round` fields appear in `SKILL.md`, `BUG-ROUND.md`, `VALIDATION-AND-REPORTING.md`, and `owner-report.cjs`; keep spelling identical.
15. **Owner report**: `owner-report.cjs` (`LABELS`, the renderers, and `check`) ↔ the report format specification of the user (outside this repository) ↔ `build()` in `unit-review/final-report.cjs` ↔ `report-schema.json` and `bug-schema.json` ↔ `OWNER-REPORT.md`. The labels and the `Fix-branch` lines are also edited by other tools of the owner: do not rename them.
16. **Workflows contract**: `workflow-schema.json` ↔ `collectWorkflowSemanticErrors` ↔ the record block, the starter kinds, and the field list in `WORKFLOW-ROUND.md` ↔ `fromWorkflows`, `workflowsReport`, `ownerAnswers`, and `LABELS` in `owner-report.cjs` ↔ `verdict` in `bench/workflows/score.py`. The words `bedoeld` and `onbedoeld` and the label `Antwoord eigenaar` are read back from files of earlier audits, and other tools of the owner edit the `Fix-branch` line of a record: do not rename them.
17. **Shared prompt text**: change it in `prompt-parts.md` only.

## 9. House style (from commit `c1239b9`)

- Prompt text meant to be copied into sub-agent prompts is in ```` ```text ```` fences (companion Core discipline uses a bare fence). Copy instructions say "verbatim"; do not paraphrase those blocks.
- Imperative, terse, US English, defensive framing ("finding, validating, fixing, prioritizing"); no exploit-chain or live-testing guidance.
- Terms with fixed meaning: parent, Task tool, `research`/`general` agent, coverage unit, candidate, fingerprint, `confirmed`/`needs_validation`/`rejected`, scratch/artifacts, promotion, target-neutral, source/local boundary.
- Repository-relative `file:line` references everywhere; never absolute paths.

## 10. History

`4de1ac8` initial → `75be8dd` files moved into `skills/security-audit/` for `npx skills` → `71e1549` trace ordering validation → `f5c2df0` memory-safety companion → `b6b3f15` AI/LLM, web-protocol/auth, client-side companions → `c1239b9` house style → `158eb44` (PR #12) workflow, findings contract and validators reworked end to end (coverage ledger + its validator and tests, profiles, budget, promotion procedure, plus the six companions supply-chain, cloud, protocols, resource-exhaustion, data-isolation, desktop/mobile/IPC) → `c1c8a8c` guidance vs. full audit modes → bug round: `bug-schema.json` + `validate-findings.cjs --bugs`, `FUNCTIONAL-BUGS.md`, `BUG-ROUND.md`, wiring in `SKILL.md` and `VALIDATION-AND-REPORTING.md` (`BUGS.md`), tests 65 → 75 (`470dd9f`..`c47775f`). → `317357e` merge of upstream `ff8913c` (88 commits: unit review as the default audit, diff review, threat model, dependency check, `advise.cjs`, CI), with the own additions kept → bug round after a unit review, owner report → workflow round with its test set (design in `docs/superpowers/specs/2026-12-27-workflow-round-design.md`).

Merging upstream: `git remote` for upstream is not configured by default; merge with a merge commit, keep the files marked **Own** in §2, keep `--bugs` and `--workflows` in `validate-findings.cjs`, and run all tests of §6.
