# Ontwerp: optionele ronde voor functionele bugs

Datum: 2026-12-21 · Status: klaar voor goedkeuring

## Doel en waarom

De `security-audit`-skill vindt alleen beveiligingsfouten: elke finding moet een vertrouwensgrens en een gevolg hebben (`SKILL.md` → Require a boundary and result). Functionele bugs (verkeerde berekeningen, foutafhandeling die data kwijtraakt, randgevallen die crashen) vallen daar bewust buiten en worden nu afgewezen of verdwijnen.

Rick wil dat een full audit optioneel óók op functionele bugs jaagt, met de resultaten in een **apart bestand naast het rapport**. Recon en sandbox-opzet worden dan maar één keer betaald.

## Doelen

- Een optionele bug-ronde in full audit mode, standaard uit.
- Dezelfde bewijslat als de security-flow: gestructureerde hunter-output, een verse verifier per kandidaat, machine-gevalideerde JSON, en prose die daaruit wordt afgeleid.
- Output: `bugs.json` (bron van waarheid) en `BUGS.md` (afgeleid), naast `REPORT.md`.
- De formatspecificatie (`~/.claude/formats/security-audit-format.md`) krijgt een sectie voor `BUGS.md`.

## Non-goals

- Geen bugs in guidance mode.
- Geen bug-units in de coverage-ledger; het ledger-contract en `validate-coverage-ledger.cjs` blijven ongewijzigd.
- Geen wijzigingen aan `findings.json`, `report-schema.json` of de inhoud van de drie bestaande rapportbestanden (behalve één verwijzing, zie Phase 6).
- Geen stijl-, lint- of "code smell"-opmerkingen: alleen gedrag dat aantoonbaar afwijkt van wat bedoeld is.

## Anti-goals (mislukt, ook als het technisch werkt)

- De bug-ronde vertraagt of verdunt de security-audit: hij gebruikt nooit het security-budget of de security-reserves.
- Een security-relevante bug verdwijnt in `BUGS.md` als "gewone bug" zonder dat dat zichtbaar is.
- `BUGS.md` wordt een lijst onbewezen vermoedens.

## Randvoorwaarden

- Alle safety-regels uit `SKILL.md` gelden onverkort (sandbox, geen netwerk, geen installs, geen deployed systemen, promotion-procedure).
- Huisstijl uit `AGENTS.md` §9: Engels in de skill, prompt-blokken in ```` ```text ````-fences, `subagent_type`-headings.
- Een nieuw schema mag alleen keywords gebruiken die `validate-findings.cjs` al ondersteunt (`SUPPORTED_KEYWORDS`).
- Rick's formatregels: labels en koppen Nederlands, inhoud van records Engels.

## Aanpakken

| Aanpak | Afweging | Keuze |
|---|---|---|
| **A. Aparte optionele ronde na Phase 5** | Security-flow blijft onaangeroerd, eigen budget; kost een tweede schema en een validator-uitbreiding. | **Gekozen** door Rick |
| B. Bugklassen als units in de bestaande hunting-waves | Coverage-tracking en prior-run-vergelijking, maar grijpt diep in Phase 2–5 en laat security en bugs om dezelfde agents concurreren. | Afgevallen |
| C. Alleen Markdown, geen JSON/validator | Kleinst, maar breekt met het principe van machine-gevalideerde JSON als bron. | Afgevallen |

## Ontwerp

### Aanzetten

- Bij full audit setup: `bug_round` in `run-metadata.json`, standaard `{"enabled": false}`. Aan alleen als de gebruiker erom vraagt.
- Bij aan: `{"enabled": true, "budget": <int|null>, "subsystems": [...], "status": "planned|complete|incomplete", "incomplete_reason": <string|null>}`.

### Plek in de workflow

Nieuwe optionele stap **"Bug round"**, uitgevoerd na Phase 5 en vóór Phase 6, zodat Phase 6 alle outputs in één keer schrijft. De zes fase-nummers blijven ongewijzigd (prior runs en verwijzingen blijven kloppen). Beschreven in een nieuw bestand `BUG-ROUND.md`; `SKILL.md` verwijst ernaar in de workflow-lijst.

### Bugklassen: `FUNCTIONAL-BUGS.md`

Zelfde skelet als de companions (`AGENTS.md` §7), met o.a.:

- Error handling and data loss (swallowed errors, partial writes, missing rollback)
- Boundary values and edge cases (empty, zero, max, off-by-one, unicode, timezones)
- Calculation, rounding, and unit errors
- State and lifecycle errors (invalid transitions, stale state, missing cleanup)
- Concurrency errors without an attacker (lost updates, ordering, deadlock)
- Caller/callee contract mismatches (nullability, units, ordering, return codes)
- Configuration defaults and fallback behavior

Validation rules eisen: bedoeld gedrag moet uit de bron blijken (tests, docs, types, naamgeving, specificatie), niet uit de smaak van de hunter.

### Uitvoering

1. Bepaal subsystemen uit `architecture.md` (bij `quick`: één toewijzing voor alles in scope).
2. Eén `general` bug-hunter per subsystem, prompt met Core discipline + klassen + validation rules uit `FUNCTIONAL-BUGS.md` en het promotion-blok verbatim.
3. Gestructureerd hunter-resultaat (JSON): `candidates[]` met `proposed_verdict` `confirmed` of `needs_validation`, plus `subsystem` en `reviewed_paths`.
4. Eén verse `general` verifier per unieke fingerprint (nooit de hunter): `confirmed | needs_validation | rejected`.
5. Een kandidaat met mogelijke security-impact krijgt `security_relevant: true` en een reden. Die blijft in `bugs.json` (security-fasen zijn al klaar) en `BUGS.md` toont hem bovenaan met een markering. Hij gaat niet stilzwijgend naar `findings.json`.

Geen critic-rondes en geen aparte Phase 5-verificatie: de bug-ronde is één ronde, de verifier is de onafhankelijke check.

### Budget

- Eigen `bug_round.budget`, apart van de security-`budget`. Wordt pas aangesproken nadat Phase 5 klaar is; security-reserves zijn nooit beschikbaar.
- Vooraf reserveren: verifiers ≈ 30% van het bug-budget. Hunters tot de rest op is; niet-bezochte subsystemen worden gemeld.
- Budget op voordat alle kandidaten gevalideerd zijn: valideer in fingerprint-volgorde, `bug_round.status: "incomplete"`, `incomplete_reason: "bug_validation_budget_exhausted"`. Ongevalideerde kandidaten komen niet in `bugs.json`.
- Een onvolledige bug-ronde maakt de security-run niet onvolledig.

### `bugs.json` en `bug-schema.json`

Top-level array, gesorteerd op `fingerprint`, `additionalProperties: false`, drie verdict-branches (zelfde opbouw als `report-schema.json`):

| Veld | confirmed | needs_validation | rejected |
|---|---|---|---|
| `verdict`, `fingerprint`, `title`, `description`, `subsystem`, `trace`, `evidence`, `security_relevant` (+ `security_note` als true) | req | req | req |
| `root_cause`, `intended_behavior`, `trigger {inputs[≥1], instructions[≥1], observed_result}`, `impact {score: low\|medium\|high, reason}`, `confidence`, `remediation` | req | verboden | verboden |
| `claimed_root_cause` | verboden | req | req |
| `blockers`, `validation_plan.local` | verboden | req | verboden |
| `reason` | verboden | verboden | req |

`trace`, `evidence`, `confidence`, `remediation` en het fingerprint-patroon zijn gelijk aan `report-schema.json`. Geen `conditions`, geen `attacker_perspective`, geen likelihood: impact is functioneel (low = cosmetisch/zeldzaam, medium = verkeerd resultaat met workaround, high = dataverlies, corrupte data of uitval van een kernfunctie).

### Validator

`validate-findings.cjs` krijgt een optionele vlag: `node validate-findings.cjs --bugs <run>/bugs.json` laadt `bug-schema.json` en draait de gedeelde semantische checks (gesorteerde unieke fingerprints, veilige paden, trace-volgorde, verboden velden per verdict, zichtbare `observed_result`/`remediation.strategy`, `security_note` verplicht als `security_relevant`). Zonder vlag: gedrag ongewijzigd. Tests in `validate-findings.test.cjs`.

Terminal state (a) wordt: alle Phase 6-artefacten geschreven, beide validators slagen, en bij `bug_round.enabled` ook de bugs-validator.

### Phase 6 en `BUGS.md`

- `BUGS.md` wordt afgeleid uit `bugs.json` volgens de nieuwe sectie in de formatspecificatie.
- `REPORT.md` krijgt alleen in de Coverage-sectie één regel: bug-ronde aan/uit, aantallen per impact, aantal `security_relevant`, en een verwijzing naar `BUGS.md`. Verder ongewijzigd.

### Formatspecificatie

`~/.claude/formats/security-audit-format.md`:

- Intro en Stap 6: "exact drie bestanden" → drie bestanden, plus `BUGS.md` als de bug-ronde aan stond.
- Nieuwe **Stap 5b — BUGS.md** (Nederlandse labels, Engelse inhoud):
  - Kop `# Functionele bugs`, inleidende alinea, dan `## Mogelijk security-relevant` (alleen als er zijn), daarna groepen `# Impact: high|medium|low`.
  - Record `## B01 — <titel>` met labels: Root cause, Bedoeld gedrag, Trace, Bewijs, Trigger, Begrensde reproductie, Waargenomen, Impact, Confidence, Herstel, (codeblok), Fix-branch.
  - Daarna `## Niet bevestigd` met `needs_validation`-bugs (`BNV01`: Vermoedde root cause, Trace, Bewijs, Blokkades, Lokaal oplossen, Fix-branch).
  - Afgewezen kandidaten alleen als telling in REPORT.md Coverage.
- Stap 6-controles: elk B/BNV-ID uit `BUGS.md` telt mee in de regel in REPORT.md Coverage; tellingen kloppen.

De globale `~/.claude/CLAUDE.md`-regel "Lever per run exact drie bestanden op" krijgt dezelfde uitzondering (met Rick's akkoord, het is zijn bestand).

### Te wijzigen bestanden (edit-coupling)

- Nieuw: `BUG-ROUND.md`, `FUNCTIONAL-BUGS.md`, `bug-schema.json`.
- `SKILL.md`: setup (`bug_round`), workflow-lijst, terminal states, budget-alinea.
- `VALIDATION-AND-REPORTING.md` Phase 6: `BUGS.md` en de Coverage-regel.
- `validate-findings.cjs` + test.
- `README.md` (files-tabel, "What it does"), `AGENTS.md` (index, fasen, contracten, coupling map).
- `ATTACK-CLASSES.md`: géén pointer naar `FUNCTIONAL-BUGS.md` (het is geen security-companion en mag niet in security-hunters belanden).

## Beslissingen na de builder-check (mijn keuzes, te corrigeren)

1. **De skill blijft op zichzelf bruikbaar.** `VALIDATION-AND-REPORTING.md` beschrijft `BUGS.md` in het Engels, net als de andere drie bestanden. Rick's formatspecificatie legt daar zijn eigen layout overheen, zoals ze dat nu ook doet. In de skill komen geen Nederlandse labels; de ID's `B01`/`BNV01` staan alleen in de formatspecificatie.
2. **Seeding:** de bug-ronde leest `findings.json`. `rejected`-records die alleen afvielen omdat er geen grens was ("no boundary"), en hardening-notities die een functioneel defect beschrijven, gaan als seed-leads naar de hunter van het bijbehorende subsystem. Hunters jagen daarnaast ook vanaf nul.
3. **Duplicaten:** security wint. Heeft een bug dezelfde root cause als een `confirmed`- of `needs_validation`-record in `findings.json`, dan wijst de bug-verifier hem af met `reason` die de security-fingerprint noemt.
4. **Security-run incomplete:** dan draait de bug-ronde niet. `bug_round.status: "skipped"`, `incomplete_reason: "security_run_incomplete"`, en `REPORT.md` meldt dat.
5. **Prior runs:** in deze versie niet. Elke run nummert vanaf `B01`/`BNV01`, en `BUG-ROUND.md` zegt dat expliciet. Prior-run-carry-over is een latere uitbreiding.
6. **Lege bug-budget (`null`):** één hunter per subsystem plus één verifier per kandidaat, zonder plafond. Het parent meldt de schatting vooraf.

## Besluiten van Rick (2026-12-21)

7. **`~/.claude/CLAUDE.md` aanpassen: ja.** Punt 2 van de security-audit-regel wordt: drie bestanden, plus `BUGS.md` in dezelfde run-map als de bug-ronde aan stond. Punt 7 (eindmelding) telt ook B/BNV mee. Dit gebeurt in dezelfde stap als de formatspecificatie.
8. **`fix-audit-finding` (`~/.claude/skills/fix-audit-finding/`) leert B- en BNV-records: ja.** De skill herkent `### B01 — …` en `## BNV01 — …` uit `BUGS.md` (en "fix B01" / "fix BNV2"), fixt die net als F/NV-records en werkt het Fix-branch-veld in `BUGS.md` bij. Branch-prefix voor bugs: `fix/` (bijv. `fix/b01-<slug>`). Dit is een wijziging buiten de repo en een eigen stap in het plan.

## Aan de builder

- Exacte Engelse prompttekst van `BUG-ROUND.md` en de klassen-paragrafen in `FUNCTIONAL-BUGS.md`.
- Interne opbouw van de `--bugs`-vlag in de validator (hergebruik van bestaande helpers heeft de voorkeur).
- Fingerprint-conventie voor bugs (voorstel: `bug:<module>:<slug>`).
