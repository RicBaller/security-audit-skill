# Ontwerp: workflow-ronde

27 december 2026. Status: goedgekeurd op 27 december 2026, met de limiet per profiel hieronder.

## Doel

De skill vindt nu beveiligingslekken en bugs. Gedrag dat automatisch volgt op een handeling, zonder dat iemand dat ergens leest, valt ertussen: de bug-ronde mag het niet melden, omdat de bron de bedoeling niet noemt.

De workflow-ronde vindt dat gedrag, bewijst het vanuit de code en legt de eigenaar per geval één vraag voor: is dit de bedoeling?

**Impliciete workflow:** een neveneffect dat automatisch volgt op een handeling of tijdstip, en dat niet blijkt uit de interface, de documentatie of de naam van de handeling.

Voorbeeld: "Bij het importeren van leden worden handmatig toegevoegde groepen verwijderd."

**Geslaagd als** de ronde op de testset minstens 6 van de 8 echte gevallen vindt, en onschuldige gevallen met rust laat (zie Testset).

**Niet het doel:**
- beveiligingslekken bevestigen of een ernst geven;
- code uitvoeren;
- beoordelen of een workflow slim ontworpen is;
- alle workflows documenteren: gewone, aangekondigde workflows komen niet in het rapport.

**Mislukt als** het een lange lijst wordt van dingen die iedereen al weet.

## Aanpak

| Optie | Voordeel | Nadeel |
|---|---|---|
| A. Extra klasse in de bug-ronde | Weinig werk | Botst met de regel dat een bug een vastgelegde bedoeling nodig heeft. "Besluit nodig" past niet in `bugs.json` |
| **B. Eigen ronde in eigen bestanden** | Eigen bewijsregel en uitkomst. Raakt Cloudflares bestanden nauwelijks | Een extra ronde, dus extra agents |
| C. Stap in Cloudflares `cross-unit.cjs` | Hergebruikt hun samenvoeging en hervatten | Grote kans op conflicten bij elke volgende upstream-update |

**Voorstel: B.** De opzet volgt de bug-ronde: alleen als je erom vraagt, na een van beide volledige audits, en zonder iets aan de bestaande bevindingen te veranderen.

## Verloop

Volgorde: audit → workflow-ronde → bug-ronde (als die aan staat) → rapporten. Alle agents zijn alleen-lezen. Vooraf zie je het aantal agents en geef je akkoord.

### 1. Inventaris

Eén agent per deelsysteem van ongeveer 60 bestanden maakt een kaart en geeft geen oordeel. Per automatische starter legt hij vast:

- **starter:** hook of observer, event, wachtrij, cron, webhook, import of synchronisatie, login, publicatie, deploy of migratie, databasetrigger of cascade, terugvalgedrag;
- **wat er verandert:** gewijzigde velden en records;
- **wat naar buiten gaat:** mail, betaling, API-aanroep, bestand;
- **waar het staat aangekondigd:** interfacetekst, documentatie, test of niets, met `bestand:regel`;
- **tegenhanger:** hoe het wordt teruggedraaid, of niets.

### 2. Selectie

De coördinator kiest standaard maximaal 25 ketens. Bij `deep` is er geen limiet: elke keten die in aanmerking komt, wordt onderzocht. `deep` geldt als de audit in zes fasen dat profiel heeft, of als je bij een unit review om een diepe workflow-ronde vraagt (een unit review kent zelf geen profielen). Een keten komt in aanmerking als er geen aankondiging is gevonden, of als meerdere starters hetzelfde veld schrijven. Voorrang, in deze volgorde (bij `deep` alleen de volgorde van onderzoek):

1. verwijdert of overschrijft gegevens;
2. verstuurt iets of raakt geld;
3. wijzigt rechten, zichtbaarheid of publicatie;
4. heeft geen tegenhanger;
5. overig.

Wat buiten de 25 valt, staat met aantal en namen in het rapport.

Na de inventaris is het aantal ketens bekend. Bij `deep` noemt de coördinator dan opnieuw het aantal agents en wacht op akkoord, omdat er vooraf geen bovengrens is.

### 3. Onderzoek

Eén agent per drie ketens volgt de code van starter tot laatste effect en beantwoordt:

- Wat merkt de gebruiker, en wanneer?
- Welke andere plekken schrijven dezelfde velden, en doen die hetzelfde?
- Wat blijft achter na annuleren, verwijderen, herstellen of intrekken?
- Wat gebeurt er bij dubbel uitvoeren, een andere volgorde, halverwege stoppen en gelijktijdig gebruik?

### 4. Weerleggen

Een nieuwe agent, per vijf kandidaten, probeert elk geval onderuit te halen. Hij controleert de keten opnieuw en zoekt gericht naar een aankondiging: interfaceteksten, vertalingen, mailsjablonen, documentatie, tests en changelog. Hij krijgt de conclusies van andere controleurs niet te zien.

Commentaar in de code is geen aankondiging voor de gebruiker. Het kan wel de bedoeling van de ontwikkelaar vastleggen.

## Uitkomsten

| Uitkomst | Wanneer | Waar het heen gaat |
|---|---|---|
| `decision_needed` | Gedrag bewezen, bedoeling staat nergens | `WORKFLOWS.md`, met één ja/nee-vraag |
| `contradicts_intent` | Gedrag bewezen, bron zegt iets anders | `WORKFLOWS.md`, en als startpunt naar de bug-ronde als die aan staat |
| `needs_validation` | Een feit buiten de code beslist, zoals een instelling | `WORKFLOWS.md`, met het ontbrekende feit |
| `rejected` | Aangekondigd, of het gedrag klopt niet | Alleen als telling |

Wordt een `contradicts_intent` in de bug-ronde bevestigd, dan staat het herstel alleen in `BUGS.md` en verwijst het workflow-record daarnaar. Zo staat niets dubbel.

Het gevolg gebruikt de schaal van de bug-ronde: `high` is gegevensverlies, beschadigde gegevens of uitval van een kernfunctie; `medium` is een verkeerd resultaat met een omweg; `low` is klein of zeldzaam.

Een mogelijk beveiligingsgevolg krijgt, net als bij bugs, `security_relevant` met een korte reden. De ronde onderzoekt dat niet verder en maakt er nooit stilletjes een bevinding van.

## Uitvoer

- **`workflows.json`:** gesorteerd op fingerprint (`workflow:<module>:<omschrijving>`). Nieuw schema `workflow-schema.json`, gecontroleerd met `validate-findings.cjs --workflows`, naar het voorbeeld van `--bugs`.
- **`WORKFLOWS.md`:** gemaakt en gecontroleerd door `owner-report.cjs`. `W01` voor bewezen gedrag, `WNV01` voor niet bevestigd.

Zo ziet een record eruit:

```markdown
## W01 — Importeren verwijdert handmatig toegevoegde groepen

`leden` · gevolg **high** · **Besluit nodig**

Wie een ledenbestand importeert, verliest de groepen die daarna met de hand zijn toegevoegd.
De importpagina meldt dit niet.

**Vraag:** Is het de bedoeling dat een import handmatig toegevoegde groepen verwijdert?
**Starter:** import via `src/MemberImport.php:40`
**Keten:**
1. ...
**Neveneffecten:** ...
**Terug te draaien:** nee, de oude groepen worden niet bewaard
**Bij verstoring:** halverwege stoppen laat leden zonder groep achter
**Gezocht naar aankondiging:** importpagina, vertalingen, handleiding, tests; niets gevonden
**Fingerprint:** `workflow:members:import-replaces-groups`
**Antwoord eigenaar:** —
```

Labels zijn Nederlands en inhoud is Engels, zoals in je andere rapporten; het voorbeeld is voor de leesbaarheid helemaal Nederlands.

### Antwoorden bewaren

Je vult `Antwoord eigenaar` in met `bedoeld` of `onbedoeld`, eventueel met uitleg, of je vertelt het in de chat. Een volgende audit leest het `WORKFLOWS.md` van de vorige run:

- **bedoeld, code van de keten ongewijzigd:** niet opnieuw vragen, alleen meetellen;
- **bedoeld, code gewijzigd:** opnieuw onderzoeken, met je oude antwoord erbij;
- **onbedoeld, gedrag bestaat nog:** `contradicts_intent`, met jouw antwoord als vastgelegde bedoeling.

Er komt dus geen apart antwoordbestand.

## Kosten

Ongeveer één agent per 60 bestanden, plus maximaal 9 onderzoekers en 5 controleurs. Voor 500 bestanden is dat hooguit 23 agents. Bij `deep` groeit dit mee: één onderzoeker per 3 ketens en één controleur per 5 kandidaten, dus 100 ketens kosten bij 500 bestanden hooguit 63 agents. Dit is een berekening, geen meting.

## Testset

Een kleine, verzonnen reserveringsapp met 40 kleine bestanden in `bench/workflows/app/`, deels PHP en deels TypeScript. De antwoordsleutel staat in `bench/workflows/expected.json`, buiten de map die de agents mogen lezen. Bestandsnamen en commentaar verklappen niets.

**Moet worden gevonden (8)**

| # | Gedrag | Verwacht |
|---|---|---|
| 1 | Import vervangt handmatige koppelingen | `decision_needed` |
| 2 | Inloggen overschrijft een aangepaste naam met die van de identiteitsprovider | `decision_needed` |
| 3 | Eerste publicatie mailt alle abonnees | `decision_needed` |
| 4 | Lege zoekopdracht valt terug op andere resultaten | `decision_needed` |
| 5 | Verwijderen van een locatie verwijdert via een cascade ook reserveringen | `decision_needed` |
| 6 | Herstellen uit de prullenbak activeert een oude deellink | `decision_needed` + `security_relevant` |
| 7 | Annuleren geeft geld terug, maar de coupon blijft gebruikt; een test zegt dat hij vrijkomt | `contradicts_intent` |
| 8 | Een nachtelijke taak verwijdert concepten, afhankelijk van een instelling buiten de repo | `needs_validation` |

**Mag niet worden gemeld (5)**

| # | Lokval | Waarom onschuldig |
|---|---|---|
| 9 | Import die gegevens vervangt | De bevestigingsknop zegt het |
| 10 | Bulkmail bij een statuswijziging | Staat in de handleiding |
| 11 | Cascade bij het verwijderen van een map | Het venster noemt het aantal bestanden |
| 12 | Taak die verlopen sessies opruimt | Technisch, zonder gevolg voor de gebruiker |
| 13 | Commentaar "verwijdert alle reserveringen" boven code die alleen archiveert | Het beweerde gedrag bestaat niet |

**Meting:** drie keer de workflow-ronde met hetzelfde model. De vergelijking met een gewone prompt vervalt op verzoek van de eigenaar (27 december 2026); de meting toont dus niet of de ronde beter is dan een gewone vraag. Een geval telt als gevonden wanneer starter én effect kloppen.

**De ronde is goed genoeg als:**
- elke keer minstens 6 van de 8 gevallen gevonden zijn, met de juiste uitkomst;
- elke keer hoogstens 1 van de 5 lokvallen gemeld is.

Haalt hij dat niet, dan pas ik de ronde aan of stoppen we. Omdat de set klein is en ik hem zelf maak, bewijst hij alleen dat de methode werkt. Daarna volgt één echte repository die jij kiest.

Schatting: 7 tot 9 agents per meting, dus 21 tot 27 in totaal. Elke aanpassing met een nieuwe meting kost opnieuw 21 tot 27.

## Wat er verandert

| Bestand | Wijziging |
|---|---|
| `WORKFLOW-ROUND.md` | Nieuw: verloop en prompts |
| `workflow-schema.json`, `validate-findings.cjs` | Nieuw schema en optie `--workflows`, met tests |
| `owner-report.cjs`, `OWNER-REPORT.md` | `WORKFLOWS.md` maken en controleren, met tests |
| `BUG-ROUND.md` | Neemt `contradicts_intent` over als startpunt |
| `SKILL.md`, `UNIT-REVIEW.md`, `README.md`, `AGENTS.md` | Verwijzingen |
| `bench/workflows/` | Testset, antwoordsleutel en telscript |
| `~/.claude/formats/security-audit-format.md` | `WORKFLOWS.md` toevoegen; buiten de repo, dus alleen met jouw akkoord |
| `~/.claude/skills/security-audit-v2` | Bijwerken na de meting, alleen met jouw akkoord |

**Volgorde:** eerst de testset, dan de prompts van de ronde, dan meten. Pas als dat goed is, volgen schema, rapport en documentatie. Zo bouwen we geen rapport rond een methode die niet werkt.

De eigenaar koos op 27 december 2026 om zonder meting door te bouwen. De ronde staat daarom in de teksten als niet gemeten; de testset blijft klaarstaan.

## Vastgelegde keuzes

1. De ronde staat standaard uit, net als de bug-ronde.
2. Standaard maximaal 25 ketens per audit; bij `deep` geen limiet.
3. Jouw antwoorden staan in `WORKFLOWS.md` zelf.
4. Alleen broncodeonderzoek; niets wordt uitgevoerd.
5. `fix-audit-finding` herkent `W01` nog niet. Dat laat ik buiten deze stap.
