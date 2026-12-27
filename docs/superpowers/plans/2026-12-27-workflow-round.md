# Workflow-ronde — implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Een optionele ronde die impliciete workflows vindt, vanuit de broncode bewijst en per geval één vraag aan de eigenaar stelt.

**Architecture:** Eerst een testset met telscript en een nulmeting, dan de prompts in `WORKFLOW-ROUND.md`, dan opnieuw meten. Alleen als de meting slaagt volgen `workflow-schema.json`, `validate-findings.cjs --workflows` en `WORKFLOWS.md` uit `owner-report.cjs`.

**Tech Stack:** Markdown-prompts, Node.js (CommonJS, zonder dependencies, `node:test`), Python 3.11 standaardbibliotheek voor `bench/`.

**Spec:** `docs/superpowers/specs/2026-12-27-workflow-round-design.md`

## Global Constraints

- Skilltekst in het Engels, imperatief en beknopt (`AGENTS.md` §9). Rapport: labels Nederlands, inhoud Engels.
- Standaard maximaal 25 ketens; bij `deep` geen limiet, met een nieuw akkoord na de inventaris.
- Uitkomsten, letterlijk: `decision_needed`, `contradicts_intent`, `needs_validation`, `rejected`.
- Agents zijn alleen-lezen; niets wordt uitgevoerd. De ronde staat standaard uit.
- `DATA_RULE` en `SECRET_RULE` komen uit `prompt-parts.md`; kopieer hun tekst niet.
- Schema gebruikt alleen `SUPPORTED_KEYWORDS`, zonder `$ref`. Gedrag voor `findings.json` en `--bugs` verandert niet.
- Metingen kosten agents: vraag vóór Task 2 en Task 4 akkoord.
- Branch `feat/workflow-round`. Conventional Commits, geen AI-regel, niet pushen. Bestanden buiten de repo alleen met akkoord.

## Review Focus

- **Geen enkele keten gevonden:** `[]` is geldig en `WORKFLOWS.md` zegt dat er niets is. Test in Task 5 en 6.
- **Een antwoord met uitleg** (`bedoeld — zie handleiding`) wordt herkend; een ander woord geeft een fout en telt niet als leeg. Test in Task 6.
- **Een bestaand `WORKFLOWS.md` met antwoorden** wordt nooit overschreven. Test in Task 6.
- **Inventaris valt voor een deelsysteem uit:** dat deelsysteem staat met reden in het rapport. Test in Task 6.
- **`workflows.json` door `--bugs` of zonder optie** geeft schemafouten, geen crash. Test in Task 5.

---

### Task 1: Testset en telscript

**Files:**
- Create: `bench/workflows/app/**`, `bench/workflows/expected.json`, `bench/workflows/score.py`, `bench/workflows/test_score.py`, `bench/workflows/README.md`

**Interfaces:**
- Produces: antwoordformaat van elke meting: een JSON-array van `{"title", "outcome", "security_relevant", "trace": [{"file", "line", "description"}]}`.
- Produces: `score(records: list, cases: list) -> dict` met `correct`, `found`, `decoys`, `wrong_outcome`, `extra`, `passed`.
- Produces: `python3 bench/workflows/score.py <reply.json>...`; exit 0 = elke meting haalt de grens, 1 = niet, 2 = foute invoer.

- [ ] **Step 1:** Schrijf `test_score.py`: een antwoord met alle 8 gevallen slaagt; 6 goed slaagt en 5 niet; 1 lokval slaagt en 2 niet; een verkeerde uitkomst telt als `found`, niet als `correct`; geval 6 zonder `security_relevant` is niet `correct`; een `rejected` lokval telt niet; twee records voor één geval tellen één keer. Controleer ook dat elk bestand uit `expected.json` bestaat en dat de app geen verklappende woorden bevat.
- [ ] **Step 2:** `python3 bench/workflows/test_score.py` → faalt, `score` bestaat niet.
- [ ] **Step 3:** Bouw de app (13 gevallen uit het ontwerp), de sleutel en het telscript. Een record hoort bij een geval als de trace een `starter`-bestand én een `effect`-bestand van dat geval bevat.
- [ ] **Step 4:** Tests slagen; `php -l` op elk PHP-bestand als PHP er is.
- [ ] **Step 5:** Commit `test(bench): add implicit workflow cases to measure the workflow round`.

### Task 2: Nulmeting (akkoord nodig, 3 agents)

**Files:** Create: `bench/workflows/baseline-prompt.md`

- [ ] **Step 1:** Schrijf de gewone prompt: zoek impliciete workflows, met de vier uitkomsten in één zin elk en het antwoordformaat van Task 1. Geen methode.
- [ ] **Step 2:** Kopieer `app/` naar een lege tijdelijke map zonder "bench" of "workflow" in het pad. Draai drie verse alleen-lezen agents, die alleen dat pad krijgen.
- [ ] **Step 3:** Tel met `score.py` en lees de titels na: komt starter en effect echt overeen? Zet cijfers, model en datum in `README.md`; commit.

### Task 3: Prompts van de ronde

**Files:** Create: `skills/security-audit/WORKFLOW-ROUND.md`

**Interfaces:**
- Produces: inventaris `{"subsystem", "workflows": [{"id", "name", "starter": {"kind", "at"}, "writes": [{"field", "at"}], "sends": [{"what", "at"}], "announced": [{"where", "at"}], "reverse": {"at"} | null}], "notes"}`.
- Produces: onderzoeker `{"candidates": [record], "notes"}`; controleur `{"decision", "record"}`.

- [ ] **Step 1:** Schrijf de secties `When it runs`, `Inventory`, `Selection`, `Investigators`, `Refuters`, `Outcomes`, `Earlier answers`, `Output` volgens het ontwerp. `Selection` bevat de limiet van 25, `deep` zonder limiet en de vijf voorrangsregels.
- [ ] **Step 2:** `node --test skills/security-audit/attack-classes.test.cjs` slaagt (geen gekopieerde prompttekst). Commit `feat(security-audit): add workflow round prompts to find unannounced automatic behavior`.

### Task 4: Meting en besluit (akkoord nodig, 21 tot 27 agents)

- [ ] **Step 1:** Draai de ronde drie keer op een verse kopie van `app/`; tel en lees na zoals in Task 2.
- [ ] **Step 2:** Vergelijk met de nulmeting volgens de drie eisen in het ontwerp. Haalt de ronde ze niet: stop, leg de cijfers voor en ga niet door met Task 5.
- [ ] **Step 3:** Zet de cijfers in `bench/workflows/README.md`; commit.

### Task 5: Schema en validator

**Files:** Create: `skills/security-audit/workflow-schema.json`. Modify: `skills/security-audit/validate-findings.cjs` en de test ervan.

**Interfaces:**
- Produces: `validateDocument(doc, schema, null, { kind: "workflows" })` en `collectWorkflowSemanticErrors(records)`.
- Alle records: `verdict`, `fingerprint` (`^workflow:[A-Za-z0-9][A-Za-z0-9._:/@+-]*$`), `title`, `description`, `subsystem`, `trace`, `evidence`, `security_relevant` (met `security_note` als `true`).
- `decision_needed` en `contradicts_intent` ook: `starter {kind, file, line}`, `side_effects` (≥1), `reversal`, `disruption`, `announcement_search` (≥1), `impact {score, reason}`. De eerste heeft `question`, de tweede `stated_intent {file, line, description}`; heeft de eigenaar de bedoeling gegeven, dan `owner_answer` in plaats van `stated_intent`.
- `needs_validation` ook: `blockers` (≥1), `validation_plan {local?, deployment?}`. `rejected` ook: `reason`.

- [ ] **Step 1:** Tests: elke uitkomst geldig; `[]` geldig; `question` ontbreekt of staat bij de verkeerde uitkomst; `stated_intent` en `owner_answer` allebei of geen van beide; verkeerde volgorde en dubbele fingerprint; `--workflows` samen met `--bugs` geeft de usage-melding; `workflows.json` via `--bugs` geeft fouten.
- [ ] **Step 2:** Tests falen → bouwen → alle validatortests slagen. Commit `feat(security-audit): validate workflow records so unproven behavior stays out of the report`.

### Task 6: `WORKFLOWS.md`

**Files:** Modify: `skills/security-audit/owner-report.cjs`, `owner-report.test.cjs`, `OWNER-REPORT.md`

**Interfaces:**
- Consumes: `workflows.json`, `workflow-round.json` (`enabled`, `depth` (`standard` of `deep`), `status`, `incomplete_reason`, `subsystems`, `unhunted`, `not_selected`).
- Produces: `ownerAnswers(markdown) -> Map<fingerprint, {answer: "bedoeld" | "onbedoeld", note}>`, en `--answers <WORKFLOWS.md>`, dat deze Map als JSON toont.

- [ ] **Step 1:** Tests: labels en volgorde uit het ontwerp; `W` vóór `WNV`; ketens buiten de 25 met aantal en naam; `deep` vermeldt dat er geen limiet gold; bestaand bestand wordt niet overschreven; `--check` vindt een gewijzigde titel maar accepteert een ingevuld antwoord; de drie antwoordvormen uit Review Focus.
- [ ] **Step 2:** Tests falen → bouwen → slagen, ook de bestaande. Commit `feat(security-audit): write workflow questions for the owner and read their answers back`.

### Task 7: Aansluiten en documenteren

**Files:** Modify: `SKILL.md`, `UNIT-REVIEW.md`, `BUG-ROUND.md`, `VALIDATION-AND-REPORTING.md` (in `skills/security-audit/`), `README.md`, `AGENTS.md`

- [ ] **Step 1:** Voeg de tabelrij en beslisregel toe in `SKILL.md`, de stap in `UNIT-REVIEW.md`, `contradicts_intent` als startpunt in `BUG-ROUND.md`, en de zes-fasenvolgorde (na Phase 5, vóór de bug-ronde) in `VALIDATION-AND-REPORTING.md`.
- [ ] **Step 2:** Werk `README.md` en `AGENTS.md` bij (bestandstabel, contract, koppelingen, eigen bestanden).
- [ ] **Step 3:** Alle testgroepen uit `CONTRIBUTING.md` slagen, naast elkaar gedraaid. Commit `docs(security-audit): describe the workflow round for agents and readers`.

### Task 8: Buiten de repo (akkoord nodig)

- [ ] **Step 1:** Voeg `WORKFLOWS.md` toe aan `~/.claude/formats/security-audit-format.md`, na een back-up.
- [ ] **Step 2:** Werk `~/.claude/skills/security-audit-v2` bij, na een back-up; behoud naam en omschrijving van die kopie.
- [ ] **Step 3:** Proef op één echte repository die de eigenaar kiest.
