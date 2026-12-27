# Workflow Round

An optional round that finds implicit workflows: effects that follow automatically from an action, an event, or a time, and that the interface, the documentation, and the name of the action do not tell the person who starts them. The round proves each effect from source and asks the owner one question: is this intended?

It is not a security review and not the bug round. A bug needs an intention that the source states; here the source is often silent, and that silence is the result. The round never changes `findings.json`, `final.json`, `bugs.json`, a verdict, or a severity.

This round is not measured yet: tell the user that its results can be incomplete or wrong.

## When it runs

Run this round only when the user asks for it. It runs after either full audit:

- After a unit review ([UNIT-REVIEW.md](UNIT-REVIEW.md)): after the last pass and its second check, when `$OUT/final.json` exists. Skip it when units were not reviewed.
- After Phase 5 of a six-phase audit, when `run_status` is not `incomplete`.

When the bug round is also on, run this round first: its `contradicts_intent` records are seed leads for the bug hunters ([BUG-ROUND.md](BUG-ROUND.md)).

Record the state in `$OUT/workflow-round.json`: `enabled`, `depth` (`standard` or `deep`), `status` (`planned`, `complete`, `incomplete`, or `skipped`), `incomplete_reason` (string or null), `subsystems` (array of names), `unhunted` (array of `{"subsystem", "reason"}`), and `not_selected` (array of `{"name", "at"}`). `depth` is `deep` when the profile of the six-phase audit is `deep`, or when the user asks for a deep workflow round. Otherwise it is `standard`.

All agents are read-only `research` agents. They execute nothing, so every result is derived from source.

**Agents and approval.** Before the first agent, tell the user the number: one inventory agent for each subsystem of about 60 files or fewer; then one investigator for 3 chains, and one refuter for 5 candidates. With `standard` that is at most 9 investigators and 5 refuters. With `deep` there is no upper limit: after the inventory, give the user the number of chains and agents and wait for approval again. When the user approves fewer agents, investigate the chains in the order of `Selection` and put the rest in `not_selected`.

Write each prompt to `$OUT/workflow-prompts/` and save each reply unchanged in `$OUT/workflow-replies/`, so that an interrupted round continues with the prompts that have no reply. Discard a malformed reply without repairing it, and start one fresh agent for that prompt. When that also fails, put the subsystem in `unhunted` or the chains in `not_selected`, with the reason in `incomplete_reason`, and set `status` to `incomplete`.

**Every prompt** starts with its block below, followed by the parts `READ_ONLY`, `DATA_RULE`, `SECRET_RULE`, and `JSON_ONLY` of [prompt-parts.md](prompt-parts.md). In `DATA_RULE`, put `=== AUDIT DATA ===` in the place of `{{MARKER}}`. Write that line after the text of the prompt, and below it the data of the agent: the checkout path, and the files, chains, or candidates that it works on.

## Inventory

Divide the source in the scope of the audit into subsystems of about 60 files or fewer. Keep a handler, its jobs and listeners, and the pages that call it together where the layout allows it. Give each agent its files, and tell it that it may read the whole repository to follow a call.

```text
## Inventory of automatic behavior

Make a map of what this code does on its own. This is a map, not a review: do not
judge, and do not report defects.

List each chain: one starter and everything that follows from it. A starter is one of:

- hook: an observer, a model or lifecycle hook, middleware, a listener, an event
- schedule: a cron entry, a timer, a delayed or queued job, a retry
- inbound: a webhook, an import, a synchronization, an upload that is processed
- identity: a login, a registration, an account link, a role or membership change
- transition: a publish, approve, archive, or status change that causes more than the change
- undo: a cancel, refund, delete, restore, revoke, unpublish, or roll back
- database: a cascade, a trigger, a default that a later step acts on
- fallback: another result, source, or value that is used when the first gives nothing
- deploy: a migration, a seed, or a start-up task that changes stored data
- setting: behavior that a configuration value or a flag turns on
- action: an ordinary action whose effect goes further than its name says

Follow each chain to its last effect, through events, queues, foreign keys, and other modules. Read
the schema and the migrations: a cascade is not visible in the handler.

For each chain, look for the place where the person who starts it is told: the text of the
page, a dialog, a button, a message, a mail, the manual, a test. Quote what it says. A code
comment does not tell a user anything: put it in "developer_text". Text that tells only a
part does not announce the rest.

Leave out: a read without an effect, the one effect that the name of an action states,
and logging.
```

```json
{
  "subsystem": "the assigned subsystem",
  "chains": [
    {
      "id": "C1",
      "name": "what happens, in one short sentence",
      "starter": {"kind": "undo", "at": "file:line"},
      "steps": [{"at": "file:line", "does": "one step"}],
      "writes": [{"field": "table.column or record", "how": "set | overwrite | delete | create", "at": "file:line"}],
      "sends": [{"what": "mail, payment, API call, file", "at": "file:line"}],
      "announced": [{"at": "file:line", "says": "the text"}],
      "developer_text": [{"at": "file:line", "says": "comment, test name, or type"}],
      "reverse": "file:line of the action that undoes it, or null",
      "setting": "file:line of a value that turns it on or off, with its default, or null"
    }
  ],
  "notes": ""
}
```

## Selection

The parent selects chains; it does not judge them. Merge the replies: chains with the same starter and the same last effect are one chain. A chain is eligible when at least one of these is true:

1. `announced` is empty, or what it says leaves out or contradicts a write, a deletion, or a message of the chain.
2. A field that it overwrites or deletes is also written by another chain or by a person.
3. The starter kind is `undo`, and it leaves a write, a grant, or a message of the original action in place.
4. `developer_text` says something else than the steps do.

Leave out a chain that only cleans up technical data and that no person can notice, for example a stale cache entry or a temporary file.

Order the eligible chains by the first line that applies: (1) deletes or overwrites data that a person entered; (2) sends a message outside the system or moves money; (3) changes rights, visibility, or publication; (4) cannot be undone; (5) other. Within a line, use the order of `at`.

With `standard`, take the first 25. Put every other eligible chain in `not_selected` with its name and place. With `deep`, take every eligible chain: there is no limit.

## Investigators

Give each investigator 3 chains. Put chains that write the same field in one prompt.

```text
## Investigation of automatic behavior

An earlier agent mapped the chains below. The map can be wrong or incomplete. For each
chain, read the code from the starter to the last effect, and answer:

1. What happens, exactly, and in which cases does it not happen? Give file:line for each
   step. Read the condition of each step.
2. What does the person who starts it see before and after? What do other people notice?
3. Which other places write the same data? Do they follow the same rule? Whose change wins?
4. What stays behind after the opposite action: a cancel, a delete, a restore, a revoke?
5. What happens when it runs two times, in another order, at the same time as another
   run, or stops halfway? Name only what follows from the code.
6. What says that it is intended, or that it is not: page text, manual, test, type, name,
   specification, comment?

Then give each chain one verdict, the first that applies:

- "rejected": the behavior does not exist, or a person who starts it is told about this
  effect before or while it happens, or no person can notice it.
- "contradicts_intent": the behavior exists, and the source states another intention. Cite it.
- "needs_validation": a fact outside the repository decides whether it happens, for example
  a deployed setting that is off by default. Name the fact.
- "decision_needed": the behavior exists, and nothing states whether it is intended.

A setting that is on by default does not make a chain "needs_validation".
A message such as "saved" or "deleted" that does not name the effect does not tell the person.
One chain can hold two separate surprises: return a record for each. Do not return a record
for a design that you would have made differently.

The question for the owner is one sentence that a person who does not read code can answer
with yes or no: "Is it intended that ...?". Name the effect, not the code.

When the effect could also have a security consequence (someone keeps or gets back access,
data becomes visible to others, a control is skipped), set "security_relevant" to true and
give the reason in "security_note". Do not investigate it further.
```

Each investigator returns `{"candidates": [record], "notes": ""}`, with a record for each chain, also for a rejected one. The record:

```json
{
  "verdict": "decision_needed",
  "fingerprint": "workflow:<module>:<short-slug>",
  "title": "the effect, in one short sentence",
  "description": "what happens, when, and who notices it",
  "subsystem": "the subsystem",
  "security_relevant": false,
  "security_note": "only when security_relevant is true",
  "trace": [
    {"kind": "entrypoint", "file": "repo/relative/path", "line": 1, "scope": "function", "description": "the starter"},
    {"kind": "sink", "file": "repo/relative/path", "line": 1, "scope": "function", "description": "the last effect"}
  ],
  "evidence": [{"file": "repo/relative/path", "line": 1, "description": "what this line proves"}],
  "starter": {"kind": "undo", "file": "repo/relative/path", "line": 1},
  "side_effects": ["each effect that the person is not told about"],
  "reversal": "how it can be undone, and what cannot",
  "disruption": "what follows when it runs two times, in another order, at the same time, or stops halfway",
  "announcement_search": ["each place that was searched, and what it says"],
  "impact": {"score": "low | medium | high", "reason": "who is affected and how"},
  "question": "Is it intended that ...?"
}
```

Which fields belong to a verdict:

- `verdict`, `fingerprint`, `title`, `description`, `subsystem`, `security_relevant`, `trace`, and `evidence`: always.
- `starter`, `side_effects`, `reversal`, `disruption`, `announcement_search`, and `impact`: `decision_needed` and `contradicts_intent`.
- `question`: only `decision_needed`.
- `stated_intent` (`file`, `line`, `description`): only `contradicts_intent`. When the owner stated the intention in an earlier answer, give `owner_answer` in its place.
- `owner_answer`: the earlier answer of the owner, as text that starts with `bedoeld` or `onbedoeld`. Only the parent adds it (`Earlier answers`). It is not allowed in a rejected record.
- `bug`: only `contradicts_intent`, and only when the bug round confirmed it: the fingerprint of the bug record.
- `blockers` (array, the missing facts) and `validation_plan` (`local`, `deployment`, or both): only `needs_validation`.
- `reason`: only `rejected`.

A trace starts at the starter and holds every file that the behavior passes, including a schema or migration that holds a cascade, and the file where the effect becomes visible. Steps between the first and the last are `propagation`. The impact scale is that of the bug round: `high` is data loss, corrupt data, or an outage of a core function; `medium` is a wrong result with a workaround; `low` is minor or rare. A fingerprint matches `^workflow:[A-Za-z0-9][A-Za-z0-9._:/@+-]*$` and holds no line, agent, impact, or verdict.

## Refuters

Merge candidates with one cause into one record. Give each refuter 5 candidates that it did not investigate, also the rejected ones when a place remains. A refuter does not see the reply of another refuter.

```text
## Refutation of claimed automatic behavior

You did not write these records. Try to refute each one from the source.

1. Open every file and line of the trace. Does each step do what the record says, under
   the conditions that it says? A name or a comment is not proof: read the code. When code
   and comment disagree, the code is what happens.
2. Search for the place where the person is told. Search the page that starts it, its
   dialogs, button labels, translations, mail templates, the manual, the help texts, the
   changelog, and the tests, with words for the effect and not only for the action. A text
   counts only when it names this effect and the person sees it before or while it happens,
   or can read it in the manual.
3. Search for code elsewhere that prevents or repairs the effect.
4. For "contradicts_intent", open the cited intention. Does it speak about this case?
5. For "needs_validation", look for the fact in the repository: a default, a deployment
   file, an example environment file. When it is there, choose another verdict.
6. Check the question: can a person who does not read code answer it with yes or no?

Give the verdict that the source supports, with the same rules as the record:
"rejected" when the person is told, nobody can notice it, or it does not happen;
"contradicts_intent" when the source states another intention; "needs_validation" when a
fact outside the repository decides whether it happens; "decision_needed" otherwise.
Do not reject a record because the behavior seems reasonable to you: whether it is
intended is the decision of the owner. Correct each field that is wrong, and keep the
fingerprint.
```

Give the refuter the record fields and their rules above. It returns `{"decisions": [{"fingerprint": "...", "record": {}}], "notes": ""}`. The record of the refuter is final. A candidate without a decision is not published: start one fresh refuter for it, and otherwise put it in `not_selected`.

## Earlier answers

When an earlier audit of the same repository has a `WORKFLOWS.md`, read the answers of the owner before `Investigators`:

```sh
node <skill-dir>/owner-report.cjs --answers <earlier audit>/WORKFLOWS.md
```

The script prints each answer by fingerprint. It stops at a text that is no answer: ask the user what it means, and do not count it as `no answer`. An answer is the word of the owner about intention, not proof of what the code does. Compare the files of the earlier trace between the earlier commit and the current commit:

- `bedoeld` (intended), and no file of the trace changed: do not investigate it again. Copy the record of the earlier `workflows.json` with the answer in `owner_answer`, so that the next audit finds the answer again. The report lists it as confirmed.
- `bedoeld`, and a file changed: investigate it again, outside the limit of 25, and give the investigator the earlier answer.
- `onbedoeld` (not intended): investigate it again, outside the limit of 25. When the behavior still exists, the verdict is `contradicts_intent` with `owner_answer`. When it is gone, drop the record and tell the user.
- No answer: the earlier record is one more chain for `Selection`.

Match on the fingerprint and on the starter: a fingerprint can differ between two audits.

## Output

The parent alone writes `$OUT/workflows.json`: a top-level array of the final records, also the rejected ones, sorted by fingerprint, each fingerprint one time. Then it validates the file:

```sh
node <skill-dir>/validate-findings.cjs --workflows --repo <checkout> $OUT/workflows.json
```

The parent corrects only serialization and order. A record that fails on content goes to a fresh refuter; success proves the format and the places, not that a behavior is real. `owner-report.cjs` then writes `WORKFLOWS.md` ([OWNER-REPORT.md](OWNER-REPORT.md)). Without a report format of the user, give the questions in your message. Set `status` to `complete` when every selected chain has a final record. `complete` does not mean that every chain was investigated: name `unhunted` and `not_selected` in the report.

A `contradicts_intent` record goes to the bug round as a seed lead when that round is on. When the bug round confirms it, `BUGS.md` holds the fix, and the workflow record names that bug in `bug`. A `security_relevant` record is never moved into the security findings without a word: tell the user, and offer a focused review.
