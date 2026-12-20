# Optionele bug-ronde — implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Een optionele bug-ronde in full audit mode die functionele bugs vindt, verifieert en vastlegt in `bugs.json` en `BUGS.md`, naast de security-outputs.

**Architecture:** Twee nieuwe promptbestanden (`BUG-ROUND.md` voor de procedure, `FUNCTIONAL-BUGS.md` voor de bugklassen) en een nieuw schema `bug-schema.json`. `validate-findings.cjs` krijgt een `--bugs`-vlag die dat schema laadt en bug-specifieke semantische checks draait. `SKILL.md` en Phase 6 verwijzen naar de ronde. Daarnaast worden drie bestanden buiten de repo bijgewerkt: de formatspecificatie, `~/.claude/CLAUDE.md` en de skill `fix-audit-finding`.

**Tech Stack:** Markdown-prompts, Node.js (CommonJS, zonder dependencies), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-21-functional-bug-round-design.md`

## Global Constraints

- Skilltekst in het Engels, US English, imperatief en beknopt (`AGENTS.md` §9). Prompt-blokken die verbatim gekopieerd worden staan in ```` ```text ````-fences.
- `bug-schema.json` gebruikt alleen keywords uit `SUPPORTED_KEYWORDS` en heeft geen `$ref`: alles staat inline, zoals in `report-schema.json`.
- `findings.json`-validatie blijft byte-voor-byte hetzelfde gedrag houden: alle bestaande 65 tests blijven groen zonder wijziging.
- De zes fase-nummers blijven ongewijzigd. De bug-ronde draait na Phase 5 en vóór Phase 6.
- `FUNCTIONAL-BUGS.md` krijgt géén pointer in `ATTACK-CLASSES.md`.
- Fixed reason strings, letterlijk: `bug_validation_budget_exhausted`, `security_run_incomplete`.
- `run-metadata.json.bug_round`: `{"enabled": false}` standaard; aan: `{"enabled": true, "budget": <int|null>, "subsystems": [...], "status": "planned|complete|incomplete|skipped", "incomplete_reason": <string|null>}`.
- Branch `feat/functional-bug-round` vanaf `main`. Conventional Commits, zonder `Co-Authored-By` of andere AI-regel (Rick's globale instructie). Niet pushen.
- Bestanden buiten de repo (`~/.claude/...`) worden niet gecommit.

## Review Focus

- **Een `findings.json` door `--bugs` halen** moet falen met schemafouten, niet crashen. Test in Task 1.
- **`bugs.json` zonder `--bugs` valideren** moet falen tegen `report-schema.json`. Test in Task 1.
- **`--bugs` zonder pad** geeft de usage-melding en exit 1. Test in Task 1.
- **`security_relevant: true` zonder `security_note`** wordt afgewezen; `false` mét note ook. Test in Task 1.
- **Lege `bugs.json` (`[]`)** is geldig. Dat is een schone run zonder bugs. Test in Task 1.

---

### Task 0: Branch en ontwerp vastleggen

**Files:**
- Commit: `docs/superpowers/specs/2026-12-21-functional-bug-round-design.md`, `docs/superpowers/plans/2026-12-21-functional-bug-round.md`

- [ ] **Step 1:** `git switch -c feat/functional-bug-round`
- [ ] **Step 2:** Commit

```bash
git add docs/superpowers/specs/2026-12-21-functional-bug-round-design.md docs/superpowers/plans/2026-12-21-functional-bug-round.md
git commit -m "docs(security-audit): add design and plan for the optional functional bug round"
```

---

### Task 1: `bug-schema.json` en `--bugs` in de validator

**Files:**
- Create: `skills/security-audit/bug-schema.json`
- Modify: `skills/security-audit/validate-findings.cjs` (`collectFindingSemanticErrors` r.485, `validateDocument` r.585, `run` r.703, exports r.759, CLI-regel r.773)
- Test: `skills/security-audit/validate-findings.test.cjs`

**Interfaces:**
- Produces:
  - `validateDocument(document, schema, kind = "findings")`, waarbij `kind` `"findings"` of `"bugs"` is. Bij `"bugs"` draait `collectBugSemanticErrors` in plaats van `collectFindingSemanticErrors`.
  - `collectBugSemanticErrors(bugs) -> string[]`, geëxporteerd.
  - CLI: `node validate-findings.cjs <path>` doet hetzelfde als nu. `node validate-findings.cjs --bugs <path>` laadt `bug-schema.json`. Bij succes: stdout `PASS: N bugs valid`. Usage-melding: `Usage: node validate-findings.cjs [--bugs] <path-to-json>`.

**Schema (`bug-schema.json`):** top-level `array`, `items.oneOf` met drie branches, overal `additionalProperties: false`.

| Veld | confirmed | needs_validation | rejected |
|---|---|---|---|
| `verdict` (`const`) | req | req | req |
| `fingerprint`: patroon `^bug:[A-Za-z0-9][A-Za-z0-9._:/@+-]*$` | req | req | req |
| `title`, `description`, `subsystem`: visible string | req | req | req |
| `trace`, `evidence`: kopie uit `report-schema.json` | req | req | req |
| `security_relevant`: boolean | req | req | req |
| `security_note`: visible string | optioneel | optioneel | optioneel |
| `root_cause`, `intended_behavior`: visible string | req | — | — |
| `trigger {inputs[≥1 string, exact], instructions[≥1 visible], observed_result visible}` | req | — | — |
| `impact {score: low\|medium\|high, reason visible}` | req | — | — |
| `confidence`, `remediation`: kopie uit `report-schema.json` | req | — | — |
| `claimed_root_cause` | — | req | req |
| `blockers[≥1 visible]`, `validation_plan {local visible}` (required `local`) | — | req | — |
| `reason` | — | — | req |

**Semantische checks (`collectBugSemanticErrors`):** gesorteerde en unieke fingerprints, positieve regels, veilige paden in `trace`, `evidence` en `remediation.code_changes`, trace-volgorde, en de verboden velden per verdict (zie tabel). Daarnaast:
- `security_relevant === true` zonder zichtbare `security_note` → `requires a visible security_note`.
- `security_relevant === false` mét `security_note` → `must not contain "security_note"`.

De eerste groep (tot en met trace-volgorde) haal je uit `collectFindingSemanticErrors` naar een gedeelde helper. Die helper gebruiken beide functies, zodat de findings-checks zich niet verdubbelen.

- [ ] **Step 1: Write the failing tests** in `validate-findings.test.cjs`. Voeg `const bugSchema = require("./bug-schema.json");` en de helpers `bugConfirmed()`, `bugNeedsValidation()` en `bugRejected()` toe (fingerprints `bug:src-total-rounding`, `bug:src-retry-drop`, `bug:src-empty-cart`). Voeg aan `runCli` een optie `args` toe die vóór het pad wordt meegegeven.

```js
const bugErrors = (value) => validateDocument(value, bugSchema, "bugs");

test("bug schema is a top-level array with three branches", () => {
  assert.equal(bugSchema.type, "array");
  assert.equal(bugSchema.items.oneOf.length, 3);
  assert.deepEqual(collectSchemaErrors(bugSchema), []);
});
test("accepts empty bugs and each complete bug branch", () => {
  assert.deepEqual(bugErrors([]), []);
  for (const bug of [bugConfirmed(), bugNeedsValidation(), bugRejected()]) assert.deepEqual(bugErrors([bug]), []);
});
test("requires the bug: fingerprint prefix", () => {
  const bug = { ...bugConfirmed(), fingerprint: "src-total-rounding" };
  assert.ok(bugErrors([bug]).length > 0);
});
test("binds security_note to security_relevant", () => {
  assert.match(bugErrors([{ ...bugConfirmed(), security_relevant: true }]).join("\n"), /requires a visible security_note/);
  assert.match(bugErrors([{ ...bugConfirmed(), security_note: "x" }]).join("\n"), /must not contain "security_note"/);
  assert.deepEqual(bugErrors([{ ...bugConfirmed(), security_relevant: true, security_note: "Totals feed an authorization limit." }]), []);
});
test("rejects confirmed-only fields on needs_validation and rejected bugs", () => {
  assert.ok(bugErrors([{ ...bugNeedsValidation(), impact: bugConfirmed().impact }]).length > 0);
  assert.ok(bugErrors([{ ...bugRejected(), trigger: bugConfirmed().trigger }]).length > 0);
});
test("requires bugs sorted by fingerprint and checks bug trace order and paths", () => {
  assert.match(bugErrors([bugNeedsValidation(), bugConfirmed()]).join("\n"), /sorted/);
  const bug = bugConfirmed(); bug.trace[0].file = "../etc/passwd";
  assert.match(bugErrors([bug]).join("\n"), /safe repository-relative/);
});
test("a findings record fails bug validation and a bug fails findings validation", () => {
  assert.ok(bugErrors([confirmed()]).length > 0);
  assert.ok(errorsFor([bugConfirmed()]).length > 0);
});
test("CLI validates bugs with --bugs", () => {
  const result = runCli(JSON.stringify([bugConfirmed()]), { args: ["--bugs"] });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^PASS: 1 bugs valid/);
});
test("CLI prints usage for --bugs without a path", () => {
  const result = spawnSync(process.execPath, [validatorPath, "--bugs"], { encoding: "utf8", timeout: CLI_TIMEOUT_MS });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage: node validate-findings\.cjs \[--bugs\] <path-to-json>/);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd skills/security-audit && node --test validate-findings.test.cjs`
Expected: FAIL. `bug-schema.json` bestaat nog niet (`Cannot find module './bug-schema.json'`).

- [ ] **Step 3: Write `bug-schema.json`** volgens de tabel hierboven.
- [ ] **Step 4: Implement `collectBugSemanticErrors`, the shared helper, `validateDocument(document, schema, kind)` and the `--bugs` CLI parsing** in `validate-findings.cjs`. `run(argv)` krijgt `process.argv.slice(2)`. De melding bij een schema-laadfout noemt het juiste schemabestand.
- [ ] **Step 5: Run the full suite**

Run: `cd skills/security-audit && node --test validate-findings.test.cjs validate-coverage-ledger.test.cjs`
Expected: alle tests PASS, inclusief de 65 bestaande en de parity-test.

- [ ] **Step 6: Commit**

```bash
git add skills/security-audit/bug-schema.json skills/security-audit/validate-findings.cjs skills/security-audit/validate-findings.test.cjs
git commit -m "feat(security-audit): validate bugs.json against a functional-bug schema"
```

---

### Task 2: `FUNCTIONAL-BUGS.md`

**Files:**
- Create: `skills/security-audit/FUNCTIONAL-BUGS.md`

**Interfaces:**
- Produces: de bloknamen die Task 3 verbatim in hunter-prompts laat kopiëren: `## Core discipline (include in every bug-hunter prompt)`, de klassen met hun **bold namen**, `## Validation rules (apply before reporting ANY bug)`.

- [ ] **Step 1: Write the file** met het companion-skelet uit `AGENTS.md` §7 (`# Functional Bugs` → `#### When to use this file` → Core discipline in een kale fence → klassen-secties met `(subagent_type: \`general\`)` → Universal moves → genummerde Validation rules). `When to use this file`: alleen in de bug-ronde wanneer `bug_round.enabled` aan staat, nooit voor security-hunters.

  Klassen, als bold namen (spec): **Error handling and data loss**, **Boundary values and edge cases**, **Calculation, rounding, and unit errors**, **State and lifecycle errors**, **Concurrency errors without an attacker**, **Caller and callee contract mismatches**, **Configuration defaults and fallback behavior**.

  Validation rules moeten minstens dit eisen:
  1. Het bedoelde gedrag blijkt uit de bron (tests, docs, types, naamgeving of specificatie), niet uit de voorkeur van de hunter.
  2. Er is een concreet trigger-input en een waargenomen of uit de bron af te leiden verkeerd resultaat.
  3. Geen stijl-, lint- of "code smell"-meldingen.
  4. Een mogelijk security-gevolg zet `security_relevant: true` met een reden. De hunter zoekt dat gevolg niet verder uit.
  5. Lokale uitvoering valt alleen onder de sandbox- en promotion-regels uit `SKILL.md`.
- [ ] **Step 2: Verify** dat er geen exploit- of live-testtekst in staat:

  Run: `grep -nEi 'production|live endpoint|deployed' skills/security-audit/FUNCTIONAL-BUGS.md`
  Expected: alleen verbiedende zinnen.
- [ ] **Step 3: Commit:** `feat(security-audit): add functional bug classes for the bug round`

---

### Task 3: `BUG-ROUND.md`

**Files:**
- Create: `skills/security-audit/BUG-ROUND.md`

**Interfaces:**
- Consumes: de blokken uit `FUNCTIONAL-BUGS.md` (Task 2) en het schema uit Task 1 (veldnamen exact gelijk).
- Produces: `bugs.json` in de run-map, en `run-metadata.json.bug_round.status` en `incomplete_reason`.

- [ ] **Step 1: Write the file** met deze secties:
  1. **When it runs.** Alleen als `bug_round.enabled` aan staat, na Phase 5 en vóór Phase 6. Is `run_status` `incomplete`, dan wordt `bug_round.status` `"skipped"` met `incomplete_reason: "security_run_incomplete"` en draait er niets.
  2. **Inputs.** De subsystemen uit `architecture.md` (bij `quick` één toewijzing voor alles in scope). Seed-leads per subsystem: `rejected`-records uit `findings.json` die alleen afvielen omdat er geen vertrouwensgrens was, plus hardening-notities die een functioneel defect beschrijven. Prior runs worden niet gebruikt en nummering begint elke run opnieuw.
  3. **Budget.** Het eigen `bug_round.budget` wordt nooit uit security-reserves betaald. Reserveer ongeveer 30% voor verifiers. Bij `null`: één hunter per subsystem en één verifier per kandidaat, met de schatting vooraf gemeld. Is het budget op, valideer dan in fingerprint-volgorde, zet `status: "incomplete"` en `incomplete_reason: "bug_validation_budget_exhausted"`, en laat ongevalideerde kandidaten buiten `bugs.json`. De security-run blijft dan wel complete.
  4. **Bug-hunter prompt** (`subagent_type: general`), in een ```` ```text ````-fence. Opbouw: subsystem en paden, seed-leads, de verbatim blokken uit `FUNCTIONAL-BUGS.md`, het promotion-blok verbatim (byte-gelijk aan dat in `HUNTING.md`), en het resultaatformaat.
  5. **Bug-hunter result.** Eén JSON-object `{"subsystem", "reviewed_paths": [...], "candidates": [...]}`. Kandidaten volgen de branch uit `bug-schema.json` met `proposed_verdict` (`confirmed` of `needs_validation`) in plaats van `verdict`. Ongeldige output of output in proza wordt weggegooid en niet gerepareerd.
  6. **Bug verifier** (fresh `general`, nooit de hunter): `{"decision": "confirmed|needs_validation|rejected", "record": {...}}`. Een duplicaat van een `confirmed`- of `needs_validation`-root-cause in `findings.json` wordt `rejected` met een `reason` die de security-fingerprint noemt.
  7. **Output.** Het parent schrijft `bugs.json`, gesorteerd op fingerprint, draait `node validate-findings.cjs --bugs <output-dir>/bugs.json` en zet `bug_round.status: "complete"`.
- [ ] **Step 2: Verify** dat het promotion-blok gelijk is:

  Run: `diff <(sed -n '/^Artifact promotion procedure/,/promotion blocker\.$/p' skills/security-audit/HUNTING.md) <(sed -n '/^Artifact promotion procedure/,/promotion blocker\.$/p' skills/security-audit/BUG-ROUND.md)`
  Expected: geen output.
- [ ] **Step 3: Verify** dat elk veld in de prompt in het schema bestaat:

  Run: `grep -oE '"[a-z_]+"' skills/security-audit/BUG-ROUND.md | sort -u`. Elke naam moet in `bug-schema.json` staan, of `proposed_verdict`, `decision`, `record`, `subsystem`, `reviewed_paths` of `candidates` zijn.
- [ ] **Step 4: Commit:** `feat(security-audit): add the optional functional bug round procedure`

---

### Task 4: Koppeling in `SKILL.md` en Phase 6

**Files:**
- Modify: `skills/security-audit/SKILL.md` (Full audit setup, `run-metadata.json`-velden, Cost budget, Full audit workflow r.168–179)
- Modify: `skills/security-audit/VALIDATION-AND-REPORTING.md` (Phase 6)

- [ ] **Step 1: `SKILL.md`**
  - Setup: `bug_round` in `run-metadata.json`, standaard `{"enabled": false}`. Alleen aan als de gebruiker erom vraagt.
  - Cost budget: één alinea die zegt dat `bug_round.budget` apart staat en nooit security-reserves gebruikt.
  - Workflow: na stap 5 de regel "**Optional bug round** — only when `bug_round.enabled`; see [BUG-ROUND.md](BUG-ROUND.md)". Stap 6 noemt ook `BUGS.md` wanneer de ronde aan stond.
  - Terminal state (a): bij `bug_round.enabled` moet ook `validate-findings.cjs --bugs` slagen, of moet `bug_round.status` `incomplete` of `skipped` zijn met de reden in het rapport.
- [ ] **Step 2: `VALIDATION-AND-REPORTING.md` Phase 6**
  - Een nieuwe subsectie `#### BUGS.md` (Engels, generiek): confirmed-bugs gegroepeerd op impact, `security_relevant`-bugs bovenaan gemarkeerd, en een aparte sectie voor `needs_validation`-bugs. Afgewezen bugs alleen als telling.
  - `REPORT.md` punt 7 (Coverage) krijgt: bug-ronde aan of uit, status, aantallen per impact, aantal `security_relevant` en een verwijzing naar `BUGS.md`.
- [ ] **Step 3: Verify**

  Run: `grep -n 'BUG-ROUND.md\|BUGS.md\|bug_round' skills/security-audit/SKILL.md skills/security-audit/VALIDATION-AND-REPORTING.md`
  Expected: treffers in setup, budget, workflow, terminal states, Phase 6 en Coverage.
- [ ] **Step 4: Commit:** `feat(security-audit): wire the optional bug round into the audit workflow`

---

### Task 5: `README.md` en `AGENTS.md`

**Files:**
- Modify: `README.md` (What it does, files-tabel)
- Modify: `AGENTS.md` (§2 index met regelaantallen, §3 fasen/run-map/reason strings, §4 nieuwe sectie `bugs.json`, §5 `--bugs`, §6 testaantal, §8 coupling map, §10 history)

- [ ] **Step 1:** Werk beide bestanden bij. Coupling map krijgt erbij:
  - `bug-schema.json` ↔ `collectBugSemanticErrors` ↔ `BUG-ROUND.md` ↔ tests.
  - Promotion-blok ook in `BUG-ROUND.md`.
  - `FUNCTIONAL-BUGS.md` hoort nooit in `ATTACK-CLASSES.md`.
- [ ] **Step 2: Verify** regelaantallen en testaantal:

  Run: `wc -l skills/security-audit/*.md skills/security-audit/*.json skills/security-audit/*.cjs && cd skills/security-audit && node --test validate-findings.test.cjs validate-coverage-ledger.test.cjs 2>&1 | grep -E '^# (tests|pass|fail)'`
  Expected: de getallen in `AGENTS.md` §2 en §6 komen overeen.
- [ ] **Step 3: Commit:** `docs(security-audit): document the optional bug round in README and AGENTS`

---

### Task 6: Formatspecificatie en `~/.claude/CLAUDE.md` (buiten de repo, niet committen)

**Files:**
- Modify: `~/.claude/formats/security-audit-format.md`
- Modify: `~/.claude/CLAUDE.md` (sectie "Security audit — outputformat")

- [ ] **Step 1: Formatspecificatie**
  - Intro en Stap 6: "exact drie bestanden" → "drie bestanden, plus `BUGS.md` als de bug-ronde aan stond".
  - Stap 1: zoek ook naar `BUGS.md` en `bugs.json`. Inventariseer `B<nr>` en `BNV<nr>`.
  - Nieuwe **Stap 5b — BUGS.md** met het template uit de spec:
    - Kop `# Functionele bugs` met een inleidende alinea.
    - `## Mogelijk security-relevant`, alleen als die er zijn.
    - Groepen `# Impact: high|medium|low`.
    - Record `## B01 — <titel>` met de labels in deze volgorde: Root cause, Bedoeld gedrag, Trace, Bewijs, Trigger, Begrensde reproductie, Waargenomen, Impact, Confidence, Herstel, (codeblok), Fix-branch, en daarna `---`.
    - Sectie `# Niet bevestigd` met `## BNV01 — <titel>` en de labels Vermoedde root cause, Trace, Bewijs, Blokkades, Lokaal oplossen, Fix-branch.
  - REPORT.md §9 Coverage: één bullet voor de bug-ronde (status, aantallen per impact, aantal security-relevant, verwijzing naar `BUGS.md`).
  - Stap 6-checks:
    - Elk B/BNV-ID in `BUGS.md` telt mee in die bullet.
    - De aantallen kloppen met `bugs.json`.
    - Titels van B-records en de Fix-branch-waarde zijn letterlijk gelijk.
- [ ] **Step 2: `CLAUDE.md`**
  - Punt 2: "Lever per run exact drie bestanden op: … plus `BUGS.md` als de bug-ronde aan stond, in dezelfde run-map."
  - Punt 5: de controle omvat ook `BUGS.md`.
  - Punt 7: de eindmelding noemt ook aantallen per impact en B/BNV.
  - Pas verder niets aan.
- [ ] **Step 3: Verify**

  Run: `grep -n 'BUGS.md' ~/.claude/formats/security-audit-format.md ~/.claude/CLAUDE.md`
  Expected: treffers in intro, Stap 1, Stap 5b, Stap 6, §9 en in CLAUDE.md punten 2, 5 en 7.

---

### Task 7: `fix-audit-finding` leert B/BNV (buiten de repo, niet committen)

**Files:**
- Modify: `~/.claude/skills/fix-audit-finding/SKILL.md`

- [ ] **Step 1:** Pas het volgende aan:
  - **Description (frontmatter):** voeg toe dat de skill ook `## B01 — …` / `## BNV01 — …` uit `BUGS.md` herkent, en "fix B01" / "fix BNV2".
  - **§1 Inlezen:** B/BNV-records komen uit `BUGS.md`. Lees bij een B-record **Herstel** in plaats van Kleinste fix, en de Trace in plaats van Locatie.
  - **§2 Branch:** ongewijzigd. Rick's regel `fix/<2-4-woorden>` geldt ook voor bugs. De spec noemde `fix/b01-<slug>`; de bestaande regel van de skill wint, omdat die Rick's globale branch-conventie volgt.
  - **§5 Committen:** voor B/BNV wordt het commitbericht `fix(<scope>): …` in plaats van `fix(security): …`. Stage nooit `BUGS.md`.
  - **§6 Fix-branch bijwerken:** voor B/BNV alleen het blok in `BUGS.md`, plus een eventuele vermelding in REPORT.md Coverage. Controleer daarna met grep.
- [ ] **Step 2: Verify**

  Run: `grep -nE 'BUGS\.md|BNV|B01' ~/.claude/skills/fix-audit-finding/SKILL.md`
  Expected: treffers in description, §1, §5 en §6.

---

### Task 8: Eindcontrole

- [ ] **Step 1:** Draai alle tests.

  Run: `cd skills/security-audit && node --test validate-findings.test.cjs validate-coverage-ledger.test.cjs`
  Expected: alles PASS.
- [ ] **Step 2:** Controleer de koppelingen.

  Run: `grep -rn 'FUNCTIONAL-BUGS' skills/security-audit/ATTACK-CLASSES.md`
  Expected: geen treffers.
- [ ] **Step 3:** Meld wat niet getest is: een echte audit-run met de bug-ronde aan heeft niet gedraaid. Alleen het schema en de validator zijn gedekt door tests.
