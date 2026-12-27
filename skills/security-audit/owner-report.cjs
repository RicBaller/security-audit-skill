#!/usr/bin/env node
"use strict";

/**
 * The owner report of a full audit: REPORT.md, FINDINGS-DETAIL.md, and NEEDS-VALIDATION.md, BUGS.md when the bug
 * round was on, and WORKFLOWS.md when the workflow round was on, with Dutch headings and labels (OWNER-REPORT.md). It runs no agent and invents nothing: a field that
 * the audit does not hold is written as an em dash.
 *
 * Usage:
 *   node owner-report.cjs --out <audit dir> [--project <name>] [--run <id>] [--date <YYYY-MM-DD>]
 *   node owner-report.cjs --out <audit dir> --check
 *   node owner-report.cjs --answers <WORKFLOWS.md of an earlier audit>
 *
 *   --out <dir>       the audit directory. It holds final.json (unit review) or findings.json (six-phase audit), and
 *                     bugs.json with bug-round.json or run-metadata.json when the bug round was on, and workflows.json
 *                     with workflow-round.json when the workflow round was on.
 *   --project <name>  the name in the title of REPORT.md (default: `repo` of run-metadata.json, else the name of the
 *                     directory above the audit directory)
 *   --run <id>        the run in the column Bron (default: `run_id` of run-metadata.json, else the directory name)
 *   --date <date>     the date in the source-only sentence (default: today)
 *   --check           write nothing: check that the files agree with each other and with the data of the audit
 *   --answers <file>  write nothing: print the answers of the owner in that file as JSON, by fingerprint
 *
 * It refuses to replace a report file that exists: owners write the state of each fix, and their answers, into these files.
 * Exit status: 0 done, or the check passed. 1 the check found a difference. 2 bad arguments or input.
 */

const fs = require("fs");
const path = require("path");
const gate = require("./diff-review/gate.cjs");

const NONE = "\u2014";
const SEVERITIES = ["critical", "high", "medium", "low", "informational"];
const IMPACTS = ["high", "medium", "low"];
const CONDITIONS = { network_routing: "network_position", environmental_dependency: "deployment", timing_dependency: "attacker_capability" };
// The groups of WORKFLOWS.md in their order, with the heading and the text in the header line of a record.
const WORKFLOW_GROUPS = [["decision_needed", "Besluit nodig"], ["contradicts_intent", "Spreekt de bedoeling tegen"], ["answered", "Eerder bevestigd als bedoeld"]];
const LABELS = {
  F: ["Root cause", "Bedoeld gedrag", "Trace", "Bewijs", "Voorwaarden", "Aanvaller / slachtoffer", "Input", "Begrensde reproductie", "Waargenomen", "Severity", "Confidence", "Herstel", "Fix-branch"],
  NV: ["Vermoedde root cause", "Trace", "Bewijs", "Blokkades", "Lokaal oplossen", "Owner-check (deployment)", "Fix-branch"],
  B: ["Root cause", "Bedoeld gedrag", "Trace", "Bewijs", "Trigger", "Begrensde reproductie", "Waargenomen", "Impact", "Confidence", "Herstel", "Fix-branch"],
  BNV: ["Vermoedde root cause", "Trace", "Bewijs", "Blokkades", "Lokaal oplossen", "Fix-branch"],
  decision_needed: ["Vraag", "Starter", "Keten", "Bewijs", "Neveneffecten", "Terug te draaien", "Bij verstoring", "Gezocht naar aankondiging", "Gevolg", "Fingerprint", "Antwoord eigenaar", "Fix-branch"],
  contradicts_intent: ["Vastgelegde bedoeling", "Starter", "Keten", "Bewijs", "Neveneffecten", "Terug te draaien", "Bij verstoring", "Gezocht naar aankondiging", "Gevolg", "Fingerprint", "Antwoord eigenaar", "Fix-branch"],
  WNV: ["Keten", "Bewijs", "Blokkades", "Lokaal oplossen", "Owner-check (deployment)", "Fingerprint", "Antwoord eigenaar", "Fix-branch"],
};

// ---- text -------------------------------------------------------------------------------------------------------

/** One line of text of an agent: no line break, so that it cannot start a heading or a label, and no live HTML or image. */
function text(value) {
  const clean = gate.cleanText(value === undefined || value === null ? "" : value, 20000);
  if (!clean) return NONE;
  // Text between backticks is shown as it is; the rest can hold no tag, image, or bold label.
  return clean.split(/(`[^`]*`)/).map((part, i) => (i % 2 ? part : part.replace(/</g, "&lt;").replace(/!\[/g, "!\\[").replace(/\*\*/g, "\\*\\*"))).join("");
}
const code = (value) => `\`${gate.cleanText(value, 1000).replace(/`/g, "'") || NONE}\``;
const sentence = (value) => { const t = text(value); return t === NONE || /[.!?]$/.test(t) ? t : `${t}.`; };
const cell = (value) => String(value).replace(/\\?\|/g, "\\|");
function clip(value, max) {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max).replace(/`(?=[^`]*$)/, (m) => ((cut.match(/`/g) || []).length % 2 ? "" : m))}\u2026`;
}
/** A fenced block that its content cannot close. */
function fence(content, language = "") {
  const body = String(content === undefined || content === null || content === "" ? NONE : content).replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  const ticks = "`".repeat(Math.max(3, ...(body.match(/`+/g) || []).map((x) => x.length + 1)));
  return `${ticks}${language}\n${body}\n${ticks}`;
}
const slug = (value) => gate.cleanText(value, 200).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "record";
const LANGUAGES = { php: "php", js: "js", cjs: "js", mjs: "js", jsx: "jsx", ts: "ts", tsx: "tsx", kt: "kotlin", kts: "kotlin", java: "java", py: "python", rb: "ruby", go: "go", rs: "rust", sh: "bash", yml: "yaml", yaml: "yaml", json: "json", sql: "sql", ss: "html", html: "html", css: "css", tf: "hcl" };
const languageOf = (file) => LANGUAGES[path.extname(String(file)).slice(1).toLowerCase()] || "text";
/** "bedoeld", "onbedoeld", null for no answer, or undefined for another text. */
function answerOf(value) {
  const clean = gate.cleanText(value || "", 2000).replace(/^[`*_\s]+/, "");
  if (!clean || clean === NONE || clean === "-") return null;
  return (/^(bedoeld|onbedoeld)(?![\p{L}\p{N}])/iu.exec(clean) || [])[1]?.toLowerCase();
}
const at = (x) => `${x.file}:${x.line}`;

// ---- records ----------------------------------------------------------------------------------------------------

const sourceOnly = (date, rest) => `Source-only verification during the audit merge (${date}); not executed. ${sentence(rest)}`;
/** The observed result; a result that says that nothing was executed gets the fixed sentence of the format. */
function observed(value, date) {
  const m = /^\s*(?:source[- ]only[^.;]*[.;]\s*)?not executed\b[.:;,]?\s*/i.exec(String(value || ""));
  return m ? sourceOnly(date, String(value).slice(m[0].length)) : text(value);
}
const traceOf = (trace) => {
  const steps = trace.map((t) => ({ kind: t.kind, ref: at(t), scope: t.scope, text: t.description }));
  // The format needs one entrypoint and one sink: a one-line trace is both, at one place.
  if (steps.length === 1) return [{ ...steps[0], kind: "entrypoint" }, { ...steps[0], kind: "sink" }];
  return steps;
};
const evidenceOf = (list) => list.map((e) => ({ ref: at(e), text: e.description }));
const changesOf = (remediation) => (remediation.code_changes || []).map((c) => ({ file: c.file_name, code: c.fixed_code }));

/** The records of a six-phase audit: findings.json, whose fields are those of the format. */
function fromSixPhase(records, date) {
  const findings = records.filter((r) => r.verdict === "confirmed").map((r) => ({
    source: r.fingerprint, fingerprint: r.fingerprint, title: r.title, severity: r.severity.overall_severity, confidence: r.confidence.score, description: r.description,
    root: r.root_cause, intended: r.intended_behavior, trace: traceOf(r.trace), evidence: evidenceOf(r.evidence),
    conditions: r.conditions.map((c) => [CONDITIONS[c.kind] || c.kind, c.description]), attacker: r.execution.attacker_perspective,
    inputs: r.execution.payloads, steps: r.execution.instructions, observed: observed(r.execution.observed_result, date),
    likelihood: r.severity.likelihood, impact: r.severity.impact, confidenceReason: r.confidence.reason,
    fix: r.remediation.strategy, changes: changesOf(r.remediation),
  }));
  const leads = records.filter((r) => r.verdict === "needs_validation").map((r) => ({
    source: r.fingerprint, fingerprint: r.fingerprint, title: r.title, description: r.description, root: r.claimed_root_cause, trace: traceOf(r.trace).slice(r.trace.length === 1 ? 1 : 0),
    evidence: evidenceOf(r.evidence), blockers: r.blockers, local: r.validation_plan.local, owner: r.validation_plan.deployment,
  }));
  const rejected = records.filter((r) => r.verdict === "rejected").map((r) => ({ source: r.fingerprint, reason: r.reason }));
  return { findings, leads, rejected };
}

const REFERENCE = /[\w.@()[\]-]+(?:\/[\w.@()[\]-]+)*\.\w+:\d+/;
/** The steps of the `path` text of a unit-review finding ("input -> step -> operation"); the last one is the finding's place. */
function pathSteps(f) {
  const parts = String(f.path || "").split(/\s*(?:->|\u2192)\s*/).map((x) => x.trim()).filter(Boolean);
  const steps = parts.map((part) => { const m = REFERENCE.exec(part); return { kind: "propagation", ref: m ? m[0] : null, scope: null, text: part }; });
  const last = steps[steps.length - 1];
  if (steps.length < 2 || (last.ref && last.ref !== at(f))) steps.push({ kind: "sink", ref: at(f), scope: null, text: f.missing_control });
  steps[0].kind = "entrypoint";
  Object.assign(steps[steps.length - 1], { kind: "sink", ref: at(f) });
  return steps;
}

/**
 * The records of a unit review: final.json. A finding is a confirmed finding of the format only when the second check
 * confirmed it and no fact outside the repository decides it. Every other finding, each primitive, and each fact for
 * the owners is a lead, which has no severity: the severity that the audit gave is in its description.
 */
function fromUnitReview(final, date) {
  const history = (f) => [`Reported by the ${f.step} as ${code(f.id)}${(f.also || []).length ? `, also as ${f.also.map(code).join(", ")}` : ""}.`,
    f.verdicts ? `Verdicts per run: ${f.verdicts.map((v) => `run ${v.run} ${v.verdict}`).join(", ")}.` : "",
    f.tracked ? `Already recorded in the repository: ${sentence(f.tracked)}` : "",
    f.location_check && f.location_check.status !== "ok" ? `Location check against the checkout: ${f.location_check.status}.` : ""].filter(Boolean).join(" ");
  const verified = (f) => Boolean(f.check) && f.check.verdict === "confirmed" && !f.holds_if;
  const evidence = (f) => [{ ref: at(f), text: f.missing_control }, ...(f.check && f.check.evidence ? [{ ref: f.check.evidence, text: f.check.reason }] : [])];
  const findings = final.findings.filter(verified).map((f) => {
    const c = f.check;
    return {
      source: f.id, title: f.title, severity: f.severity, confidence: f.confidence,
      description: `${sentence(f.path)} ${sentence(f.impact)}${f.reported_severity ? ` The reviewer rated it ${f.reported_severity}; the second check set ${f.severity}.` : ""} Checked at commit ${code(final.commit || NONE)}. ${history(f)}`,
      root: f.missing_control, intended: null, trace: pathSteps(f), evidence: evidence(f),
      conditions: [["authentication_level", c.input_controller], ["data_state", c.preconditions], ...(c.before ? [["attacker_capability", `Already possible without the defect: ${c.before}`]] : []), ...(c.blast_radius ? [["data_access", `Blast radius: ${c.blast_radius}`]] : [])],
      attacker: f.attacker, inputs: [], steps: [], observed: sourceOnly(date, `Second check, confirmed: ${c.reason || NONE}`),
      likelihood: { score: NONE, reason: c.preconditions ? `Preconditions: ${c.preconditions}` : null }, impact: { score: NONE, reason: c.gain ? `${sentence(f.impact)} Gain: ${c.gain}` : f.impact },
      confidenceReason: c.reason, fix: f.fix, changes: [],
    };
  });
  const leads = final.findings.filter((f) => !verified(f)).map((f) => {
    const verdict = f.check ? f.check.verdict : "not checked";
    return {
      source: f.id, title: f.title,
      description: `${sentence(f.path)} ${sentence(f.impact)} Attacker: ${sentence(f.attacker)} Second check: ${verdict}. The audit rated it ${f.severity}${f.holds_if ? " for the case that the outside fact favours the attacker" : ""}. Proposed fix: ${sentence(f.fix)} ${history(f)}`,
      root: f.missing_control, trace: pathSteps(f), evidence: evidence(f),
      blockers: [...(f.holds_if ? [`Holds only if: ${f.holds_if}`] : []), ...(f.check && verdict !== "confirmed" ? [f.check.reason || `The second check is ${verdict}`] : []), ...(f.check ? [] : ["The second check did not run for this finding"])],
      local: null, owner: f.holds_if ? `Check this fact: ${f.holds_if}` : null,
    };
  });
  for (const p of final.primitives) {
    leads.push({ source: p.id, title: p.title, description: `A real weakness that cannot be exploited alone. The audit rated it ${p.severity}. It would give: ${sentence(p.would_give)} ${history(p)}`,
      root: p.title, trace: [{ ref: at(p), scope: null, text: p.reason }], evidence: [{ ref: at(p), text: p.reason }], blockers: [`Needs another defect or condition: ${p.would_need || NONE}`], local: null, owner: null });
  }
  // A fact that decides a conditional finding is in the lead of that finding.
  for (const o of final.open.filter((x) => !x.finding)) {
    const claim = o.claim || o.decides;
    leads.push({ source: o.id, title: clip(gate.cleanText(claim, 2000), 160), description: `${sentence(claim)} Reported by the ${o.step} as ${code(o.id)}.`,
      root: claim, trace: [{ ref: o.evidence || null, scope: null, text: claim }], evidence: [{ ref: o.evidence || null, text: claim }], blockers: [o.decides || "The deciding fact is not in the source that the agents could read"], local: null, owner: o.decides ? `Check this fact: ${o.decides}` : null });
  }
  return { findings, leads, rejected: final.refuted.map((r) => ({ source: r.id, reason: `${r.verdict}: ${r.reason || NONE}` })) };
}

function fromBugs(bugs, date) {
  const confirmed = bugs.filter((b) => b.verdict === "confirmed").map((b) => ({
    source: b.fingerprint, title: b.title, subsystem: b.subsystem, note: b.security_relevant ? b.security_note : null, impact: b.impact, confidence: b.confidence.score, confidenceReason: b.confidence.reason,
    description: b.description, root: b.root_cause, intended: b.intended_behavior, trace: traceOf(b.trace), evidence: evidenceOf(b.evidence),
    inputs: b.trigger.inputs, steps: b.trigger.instructions, observed: observed(b.trigger.observed_result, date), fix: b.remediation.strategy, changes: changesOf(b.remediation),
  }));
  const leads = bugs.filter((b) => b.verdict === "needs_validation").map((b) => ({
    source: b.fingerprint, title: b.title, subsystem: b.subsystem, note: b.security_relevant ? b.security_note : null, description: b.description, root: b.claimed_root_cause,
    trace: traceOf(b.trace).slice(b.trace.length === 1 ? 1 : 0), evidence: evidenceOf(b.evidence), blockers: b.blockers, local: b.validation_plan.local,
  }));
  return { confirmed, leads, rejected: bugs.filter((b) => b.verdict === "rejected").length };
}

/** The records of the workflow round. A record that the owner called intended before keeps its answer and comes last. */
function fromWorkflows(workflows) {
  const all = workflows.filter((w) => w.verdict !== "rejected").map((w) => ({ ...w, source: w.fingerprint, note: w.security_relevant ? w.security_note : null, trace: traceOf(w.trace), evidence: evidenceOf(w.evidence),
    group: w.verdict === "needs_validation" ? "needs_validation" : answerOf(w.owner_answer) === "bedoeld" ? "answered" : w.verdict }));
  const order = (a, b) => WORKFLOW_GROUPS.findIndex(([g]) => g === a.group) - WORKFLOW_GROUPS.findIndex(([g]) => g === b.group) || Number(!a.note) - Number(!b.note) || IMPACTS.indexOf(a.impact.score) - IMPACTS.indexOf(b.impact.score);
  return { proven: number(all.filter((w) => w.group !== "needs_validation").sort(order), "W"), leads: number(all.filter((w) => w.group === "needs_validation"), "WNV"), rejected: workflows.length - all.length };
}

// ---- reading ----------------------------------------------------------------------------------------------------

function readJson(file) {
  let raw;
  try { raw = fs.readFileSync(file, "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
  try { return JSON.parse(raw); } catch { throw new Error(`${file} is not valid JSON`); }
}

/** A file of the six-phase contract must pass its own validator first: the records below rely on each field. */
function validated(file, value, schema, kind) {
  const errors = require("./validate-findings.cjs").validateDocument(value, readJson(path.join(__dirname, schema)), null, { kind });
  if (errors.length) throw new Error(`${file} does not pass validate-findings.cjs: ${errors[0]}`);
  return value;
}

function number(list, prefix, width = 2) {
  return list.map((r, i) => ({ ...r, id: `${prefix}${String(i + 1).padStart(width, "0")}`, title: text(r.title), branch: "nee" }));
}

function load(opts) {
  const file = (name) => path.join(opts.out, name);
  const meta = readJson(file("run-metadata.json")) || {};
  const final = readJson(file("final.json"));
  const records = final ? null : readJson(file("findings.json"));
  if (final && !["findings", "primitives", "open", "refuted", "gaps"].every((k) => Array.isArray(final[k]))) throw new Error("final.json is not the output of final-report.cjs");
  if (!final && !records) throw new Error(`no final.json and no findings.json in ${opts.out}: run final-report.cjs first`);
  const data = final ? fromUnitReview(final, opts.date) : fromSixPhase(validated("findings.json", records, "report-schema.json", "findings"), opts.date);
  const rank = (f) => SEVERITIES.indexOf(f.severity);
  data.findings = number([...data.findings].sort((a, b) => rank(a) - rank(b)), "F");
  data.leads = number(data.leads, "NV");

  const round = readJson(file("bug-round.json")) || meta.bug_round || null;
  const bugs = readJson(file("bugs.json"));
  let bugData = null;
  if ((round && round.enabled) || bugs) {
    if (!bugs && !(round && round.status === "skipped")) throw new Error("the bug round is on, but there is no bugs.json");
    bugData = fromBugs(bugs ? validated("bugs.json", bugs, "bug-schema.json", "bugs") : [], opts.date);
    // The security-relevant bugs come first, then each impact group; the numbers follow that order.
    bugData.confirmed = number([...bugData.confirmed].sort((a, b) => Number(!a.note) - Number(!b.note) || IMPACTS.indexOf(a.impact.score) - IMPACTS.indexOf(b.impact.score)), "B");
    bugData.leads = number(bugData.leads, "BNV");
    bugData.round = round || {};
  }
  const flowRound = readJson(file("workflow-round.json"));
  const workflows = readJson(file("workflows.json"));
  let flows = null;
  if ((flowRound && flowRound.enabled) || workflows) {
    if (!workflows && !(flowRound && flowRound.status === "skipped")) throw new Error("the workflow round is on, but there is no workflows.json");
    flows = { ...fromWorkflows(workflows ? validated("workflows.json", workflows, "workflow-schema.json", "workflows") : []), round: flowRound || {} };
  }
  const ledger = final ? null : readJson(file("coverage-ledger.json"));
  const base = path.resolve(opts.out);
  return { ...data, bugs: bugData, flows, final, meta, ledger, date: opts.date,
    run: gate.cleanText(opts.run || meta.run_id || path.basename(base), 100), project: gate.cleanText(opts.project || meta.repo || path.basename(path.dirname(base)), 200) };
}

// ---- rendering --------------------------------------------------------------------------------------------------

const label = (name, value) => `**${name}:** ${value}`;
const block = (name, lines) => `**${name}:**\n${lines.join("\n")}`;
const ref = (value) => (value ? code(value) : NONE);
const typedTrace = (r, name = "Trace") => block(name, r.trace.map((t, i) => `${i + 1}. \`${t.kind}\` ${ref(t.ref)}${t.scope ? ` (${text(t.scope)})` : ""}: ${text(t.text)}`));
const plainTrace = (r) => block("Trace", r.trace.map((t, i) => `${i + 1}. ${ref(t.ref)}${t.scope ? ` (${text(t.scope)})` : ""}: ${text(t.text)}`));
const evidenceBlock = (r) => block("Bewijs", r.evidence.map((e) => `- ${ref(e.ref)}: ${text(e.text)}`));
const stepsBlock = (r) => block("Begrensde reproductie", (r.steps.length ? r.steps : [null]).map((s, i) => `${i + 1}. ${text(s)}`));
const inputs = (r) => (r.inputs.length ? r.inputs : [null]).map((x) => fence(x));
const changes = (r) => r.changes.map((c) => `${code(c.file)}:\n${fence(c.code, languageOf(c.file))}`);
const scored = (name, x) => `${name} ${x.score}: ${sentence(x.reason)}`;
const conditionsOf = (r) => {
  const list = [...r.conditions];
  for (const kind of ["data_state", "authentication_level"]) if (!list.some(([k]) => k === kind)) list.unshift([kind, null]);
  return list.sort((a, b) => Number(b[0] === "authentication_level") - Number(a[0] === "authentication_level"));
};
const slugOf = (r) => { if (r.fingerprint) return code(r.fingerprint); const s = r.trace[r.trace.length - 1]; const place = String(s.ref || "").replace(/:\d+$/, ""); return code(`${place ? path.posix.dirname(place) : NONE}:${place ? path.posix.basename(place) : NONE}:${slug(r.title)}`); };

function findingBlock(f, run) {
  return [`## ${f.id} \u2014 ${f.title}`,
    `${slugOf(f)} \u00b7 severity **${f.severity}** \u00b7 confidence ${f.confidence} \u00b7 andere audit: ${NONE} \u00b7 bron: ${run}`,
    text(f.description), label("Root cause", text(f.root)), label("Bedoeld gedrag", text(f.intended)), typedTrace(f), evidenceBlock(f),
    block("Voorwaarden", conditionsOf(f).map(([k, v]) => `- ${k}: ${text(v)}`)), label("Aanvaller / slachtoffer", text(f.attacker)),
    `**Input:**\n${inputs(f).join("\n")}`, stepsBlock(f), label("Waargenomen", f.observed),
    label("Severity", `${f.severity}. ${scored("Likelihood", f.likelihood)} ${scored("Impact", f.impact)}`),
    label("Confidence", `${f.confidence}. ${sentence(f.confidenceReason)}`), label("Herstel", text(f.fix)), ...changes(f), label("Fix-branch", f.branch), "---"].join("\n\n");
}

function detail(d) {
  const lines = ["# Findings \u2014 detail (alle bevestigde findings)", `Dit bestand bevat alle ${d.findings.length} bevestigde findings van ${d.run}. De leads staan in \`NEEDS-VALIDATION.md\`.`];
  for (const s of SEVERITIES) {
    const group = d.findings.filter((f) => f.severity === s);
    if (group.length) lines.push(`# Severity: ${s}`, ...group.map((f) => findingBlock(f, d.run)));
  }
  lines.push("# Al gefixt in de geauditeerde HEAD", "Geen records.");
  return `${lines.join("\n\n")}\n`;
}

function needsValidation(d) {
  const lines = ["# Needs validation", "Dit zijn onderbouwde leads zonder severity. Elke lead heeft een concrete blokkade en een veilige vervolgstap. Stuur geen auditverkeer naar productie."];
  for (const n of d.leads) {
    lines.push(`## ${n.id} \u2014 ${n.title}`, `${slugOf(n)} \u00b7 andere audit: ${NONE} \u00b7 bron: ${d.run}`, text(n.description), label("Vermoedde root cause", text(n.root)), plainTrace(n), evidenceBlock(n),
      block("Blokkades", n.blockers.map((b) => `- ${text(b)}`)), label("Lokaal oplossen", text(n.local)), label("Owner-check (deployment)", text(n.owner)), label("Fix-branch", n.branch), "---");
  }
  return `${lines.join("\n\n")}\n`;
}

const count = (list, key, value) => list.filter((x) => key(x) === value).length;
function severityCounts(d) {
  return SEVERITIES.filter((s) => s !== "informational" || count(d.findings, (f) => f.severity, s)).map((s) => `${count(d.findings, (f) => f.severity, s)} ${s}`).join(", ");
}
function bugCounts(b) {
  const relevant = [...b.confirmed, ...b.leads].filter((x) => x.note).length;
  return `${b.confirmed.length} bevestigd (${IMPACTS.map((s) => `${count(b.confirmed, (x) => x.impact.score, s)} ${s}`).join(", ")}), ${relevant} mogelijk security-relevant, ${b.leads.length} niet bevestigd, ${b.rejected} verworpen`;
}
const unhunted = (b) => ((b.round.unhunted || []).length ? b.round.unhunted.map((u) => `${code(u.subsystem)} (${text(u.reason)})`).join(", ") : "geen gemeld");
const roundStatus = (b) => `${b.round.status || NONE}${b.round.incomplete_reason ? ` (${code(b.round.incomplete_reason)})` : ""}`;

function flowCounts(w) {
  const n = (g) => count(w.proven, (x) => x.group, g);
  return `${n("decision_needed")} besluit nodig, ${n("contradicts_intent")} in strijd met de bedoeling, ${n("answered")} eerder bevestigd als bedoeld, ${w.leads.length} niet bevestigd, ${w.rejected} verworpen`;
}
const flowDepth = (w) => (w.round.depth === "deep" ? "diep, zonder limiet" : w.round.depth === "standard" ? "standaard, maximaal 25 ketens" : NONE);
const notSelected = (w) => { const list = w.round.not_selected || []; return list.length ? `${list.length}: ${list.map((x) => `${text(x.name)} (${ref(x.at)})`).join(", ")}` : "geen"; };

function report(d) {
  const { final, meta } = d;
  const list = (value) => (Array.isArray(value) && value.length ? value.map(code).join(", ") : NONE);
  const runs = final && Array.isArray(final.runs) ? final.runs : null;
  const scope = final ? (runs ? [...new Set(runs.flatMap((r) => (r.scope && r.scope.paths) || []))] : (final.scope && final.scope.paths) || []) : meta.scope_paths;
  const units = final && final.coverage ? (final.coverage.runs || [final.coverage]).map((c) => `${c.run ? `run ${c.run}: ` : ""}${c.units_reviewed} van ${c.units_total} units gelezen`).join("; ") : null;
  const notRun = final && final.steps && final.steps.not_run && final.steps.not_run.length ? final.steps.not_run.join("; ") : null;
  const source = final ? { commit: final.commit } : meta.source_ref && typeof meta.source_ref === "object" ? meta.source_ref : { commit: meta.source_ref };
  const top = d.findings.slice(0, 3).map((f, i) => `(${i + 1}) ${f.id}: ${sentence(f.title)}`).join(" ");
  const out = [`# Security audit \u2014 ${text(d.project)} (${text(d.run)})`, "## 1. Run, scope en beperkingen",
    [`- **Profiel:** ${final ? "unit review" : text(meta.profile)} **Scope:** ${final && !scope.length ? "hele repository" : list(scope)}`,
      `- **Bronversie:** ${source.commit ? code(source.commit) : NONE}${source.branch ? ` (branch ${code(source.branch)})` : ""}${typeof source.dirty === "boolean" ? `, ${source.dirty ? "vuil" : "schoon"}` : ""}.`,
      `- **Uitvoering:** ${final ? "alleen broncodeonderzoek; geen code uitgevoerd en geen verkeer naar externe diensten van het doel" : text(meta.execution_policy)}`,
      `- **Agents:** ${meta.agents_spent !== undefined ? text(typeof meta.agents_spent === "object" ? JSON.stringify(meta.agents_spent) : meta.agents_spent) : NONE}`,
      `- **Belangrijk:** ${NONE}`,
      `- **Afwijkingen van de workflow:** ${final ? (final.gaps.length ? final.gaps.map((g, i) => `(${i + 1}) ${text(g)}`).join(" ") : "geen gemeld") : meta.run_status === "incomplete" ? `run onvolledig: ${text(meta.incomplete_reason)}` : NONE}`,
      `- **Niet gedekt (buiten repo):** ${NONE}`].join("\n"),
    "## 2. Samenvatting",
    `De audit levert ${d.findings.length} bevestigde findings op (${severityCounts(d)}), ${d.leads.length} needs-validation-leads, 0 al gefixte punten en ${d.rejected.length} verworpen kandidaten.${top ? ` Hoogst geplaatst: ${top}` : ""}`,
    "## 3. Bevestigde findings",
    `*Andere audit* verwijst naar een record uit een andere audit; deze run is niet samengevoegd, dus overal \`${NONE}\`. *Bron* geeft aan uit welke run het record komt.`,
    ["| ID | Severity | Titel | Andere audit | Bron | Grens | Waargenomen resultaat | Fix op fixbranch? |", "|---|---|---|---|---|---|---|---|",
      ...d.findings.map((f) => `| ${f.id} | **${f.severity}** | ${cell(f.title)} | ${NONE} | ${cell(d.run)} | ${cell(clip(text(conditionsOf(f)[0][1]), 110))} | ${cell(clip(f.observed, 160))} | ${f.branch} |`)].join("\n"),
    "## 4. Details per bevestigde finding", "Volledige uitwerking (trace, bewijs, input, reproductie, codefix) per finding staat in `FINDINGS-DETAIL.md`."];
  for (const f of d.findings) {
    const input = f.inputs.length ? f.inputs[0] : null;
    out.push(`### ${f.id} \u2014 ${f.title} (${f.severity})`, [
      `- **Andere audit:** ${NONE}`,
      `- **Locatie:** ${ref(f.trace[f.trace.length - 1].ref)}; entrypoint ${ref(f.trace[0].ref)}`,
      `- **Aanvaller:** ${text(f.attacker)}`,
      `- **Voorwaarden:** ${conditionsOf(f).map(([, v]) => text(v)).join("; ")}`,
      `- **Reproductie (lokaal, dummy-data):** ${input ? code(input) : NONE}`,
      `- **Resultaat:** ${f.observed}`,
      `- **Impact:** ${sentence(f.impact.reason)}`,
      `- **Prioriteit:** likelihood ${f.likelihood.score}: ${sentence(f.likelihood.reason)}`,
      `- **Kleinste fix:** ${text(f.fix)}`,
      `- **Fix-branch:** ${f.branch}`].join("\n"));
  }
  out.push("## 5. NEEDS VALIDATION (geen severity, geen bevestigde kwetsbaarheid)",
    ["| ID | Titel | Andere audit | Trace (sink) | Blokkade | Lokale vervolgstap | Owner-check deployment |", "|---|---|---|---|---|---|---|",
      ...d.leads.map((n) => `| ${n.id} | ${cell(n.title)} | ${NONE} | ${cell(ref(n.trace[n.trace.length - 1].ref))} | ${[n.blockers[0], n.local, n.owner].map((x) => cell(clip(text(x), 160))).join(" | ")} |`)].join("\n"),
    "## 6. Al gefixt in de geauditeerde HEAD", "| ID | Titel | Andere audit | Fix | Locatie |\n|---|---|---|---|---|",
    "De volledige beschrijving van het oorspronkelijke probleem en de fix staat in `FINDINGS-DETAIL.md`.",
    "## 7. Hardening-notities en positieve patronen", "### Hardening (geen finding)", `- ${NONE}`, "### Positieve patronen", `- ${NONE}`,
    "## 8. Coverage");
  const statuses = Array.isArray(d.ledger) ? [...new Set(d.ledger.map((u) => u.status))].sort().map((s) => `${s}: ${count(d.ledger, (u) => u.status, s)}`).join(", ") : null;
  out.push([final ? `- Units: ${units || NONE}.` : `- Ledger: ${Array.isArray(d.ledger) ? `${d.ledger.length} units \u2014 ${statuses}` : NONE}.`,
    final ? `- Niet uitgevoerde stappen: ${notRun ? text(notRun) : "geen gemeld"}.` : `- Critic-rondes: ${NONE}`,
    `- Records: ${d.findings.length} bevestigd, ${d.leads.length} needs validation, 0 al gefixt in HEAD, ${d.rejected.length} verworpen.`,
    ...(d.rejected.length ? d.rejected.map((r) => `- Verworpen: ${code(r.source)}: ${text(r.reason)}`) : ["- Verworpen: geen."]),
    d.bugs ? `- Bug-ronde: aan; status ${roundStatus(d.bugs)}; ${bugCounts(d.bugs)}; niet gehunt: ${unhunted(d.bugs)} \u2014 zie \`BUGS.md\`.` : "- Bug-ronde: uit.",
    ...(d.flows ? [`- Workflow-ronde: aan; status ${roundStatus(d.flows)}; ${flowDepth(d.flows)}; ${flowCounts(d.flows)}; niet onderzochte deelsystemen: ${unhunted(d.flows)} \u2014 zie \`WORKFLOWS.md\`.`] : [])].join("\n"));
  return `${out.join("\n\n")}\n`;
}

function bugsReport(b, date) {
  if (b.round.status === "skipped") return `# Functionele bugs\n\nDe bug-ronde is overgeslagen: ${b.round.incomplete_reason ? code(b.round.incomplete_reason) : NONE}.\n`;
  const note = (x) => (x.note ? ` \u00b7 **Mogelijk security-relevant:** ${text(x.note)} \u2014 niet verder beoordeeld` : "");
  const one = (x) => [`## ${x.id} \u2014 ${x.title}`, `${code(x.subsystem)} \u00b7 impact **${x.impact.score}** \u00b7 confidence ${x.confidence}${note(x)}`, text(x.description),
    label("Root cause", text(x.root)), label("Bedoeld gedrag", text(x.intended)), typedTrace(x), evidenceBlock(x), `**Trigger:**\n${inputs(x).join("\n")}`, stepsBlock(x), label("Waargenomen", x.observed),
    label("Impact", `${x.impact.score}. ${sentence(x.impact.reason)}`), label("Confidence", `${x.confidence}. ${sentence(x.confidenceReason)}`), label("Herstel", text(x.fix)), ...changes(x), label("Fix-branch", x.branch), "---"].join("\n\n");
  const lines = ["# Functionele bugs", `Status van de bug-ronde: ${roundStatus(b)}. Resultaat: ${bugCounts(b)}. Niet gehunte subsystemen: ${unhunted(b)}. Bugs zijn geen security-findings.`];
  const relevant = b.confirmed.filter((x) => x.note);
  if (relevant.length) lines.push("# Mogelijk security-relevant", ...relevant.map(one));
  for (const s of IMPACTS) {
    const group = b.confirmed.filter((x) => !x.note && x.impact.score === s);
    if (group.length) lines.push(`# Impact: ${s}`, ...group.map(one));
  }
  if (b.leads.length) {
    lines.push("# Niet bevestigd", "Dit zijn leads zonder impact-score; ze zijn niet bevestigd.");
    for (const x of b.leads) lines.push(`## ${x.id} \u2014 ${x.title}`, `${code(x.subsystem)}${note(x)}`, text(x.description), label("Vermoedde root cause", text(x.root)), plainTrace(x), evidenceBlock(x),
      block("Blokkades", x.blockers.map((v) => `- ${text(v)}`)), label("Lokaal oplossen", text(x.local)), label("Fix-branch", x.branch), "---");
  }
  return `${lines.join("\n\n")}\n`;
}

/** WORKFLOWS.md: one question for the owner per proven behavior. The answer line is read back by a later audit. */
function workflowsReport(w, bugs) {
  if (w.round.status === "skipped") return `# Impliciete workflows\n\nDe workflow-ronde is overgeslagen: ${w.round.incomplete_reason ? code(w.round.incomplete_reason) : NONE}.\n`;
  const list = (values) => values.map((v) => `- ${text(v)}`);
  const note = (x) => (x.note ? ` \u00b7 **Mogelijk security-relevant:** ${text(x.note)} \u2014 niet verder beoordeeld` : "");
  const fix = (x) => { if (!x.bug) return ""; const b = bugs && [...bugs.confirmed, ...bugs.leads].find((y) => y.source === x.bug); return ` \u00b7 herstel: ${b ? `${b.id} in \`BUGS.md\`` : code(x.bug)}`; };
  const close = (x) => [label("Fingerprint", code(x.source)), label("Antwoord eigenaar", text(x.owner_answer)), label("Fix-branch", x.branch), "---"];
  const intent = (x) => (x.stated_intent ? `${code(at(x.stated_intent))}: ${text(x.stated_intent.description)}` : "het antwoord van de eigenaar hieronder");
  const one = (x) => [`## ${x.id} \u2014 ${x.title}`, `${code(x.subsystem)} \u00b7 gevolg **${x.impact.score}** \u00b7 ${WORKFLOW_GROUPS.find(([g]) => g === x.group)[1]}${fix(x)}${note(x)}`, text(x.description),
    x.verdict === "decision_needed" ? label("Vraag", text(x.question)) : label("Vastgelegde bedoeling", intent(x)), label("Starter", `${x.starter.kind} ${code(at(x.starter))}`), typedTrace(x, "Keten"), evidenceBlock(x),
    block("Neveneffecten", list(x.side_effects)), label("Terug te draaien", text(x.reversal)), label("Bij verstoring", text(x.disruption)), block("Gezocht naar aankondiging", list(x.announcement_search)),
    label("Gevolg", `${x.impact.score}. ${sentence(x.impact.reason)}`), ...close(x)].join("\n\n");
  const lines = ["# Impliciete workflows",
    `Gedrag dat automatisch volgt op een handeling en dat de gebruiker nergens leest. Status van de workflow-ronde: ${roundStatus(w)}; ${flowDepth(w)}. Resultaat: ${flowCounts(w)}. Niet onderzochte deelsystemen: ${unhunted(w)}. Niet onderzochte ketens: ${notSelected(w)}. Alles is afgeleid uit de broncode; er is niets uitgevoerd.`,
    "Vul bij `Antwoord eigenaar` in: `bedoeld` of `onbedoeld`, met eventueel uitleg op dezelfde regel. Een volgende audit leest dat antwoord."];
  for (const [group, heading] of WORKFLOW_GROUPS) {
    const mine = w.proven.filter((x) => x.group === group);
    if (mine.length) lines.push(`# ${heading}`, ...mine.map(one));
  }
  if (w.leads.length) {
    lines.push("# Niet bevestigd", "Een feit buiten de repository bepaalt of dit gebeurt.");
    for (const x of w.leads) lines.push(`## ${x.id} \u2014 ${x.title}`, `${code(x.subsystem)}${note(x)}`, text(x.description), typedTrace(x, "Keten"), evidenceBlock(x), block("Blokkades", list(x.blockers)),
      label("Lokaal oplossen", text(x.validation_plan.local)), label("Owner-check (deployment)", text(x.validation_plan.deployment)), ...close(x));
  }
  return `${lines.join("\n\n")}\n`;
}

function render(d) {
  return { "REPORT.md": report(d), "FINDINGS-DETAIL.md": detail(d), "NEEDS-VALIDATION.md": needsValidation(d), ...(d.bugs ? { "BUGS.md": bugsReport(d.bugs, d.date) } : {}), ...(d.flows ? { "WORKFLOWS.md": workflowsReport(d.flows, d.bugs) } : {}) };
}

// ---- check ------------------------------------------------------------------------------------------------------

/** The lines outside fenced blocks: code in a fence can look like a heading or a label. */
function proseLines(content) {
  let open = null;
  return content.split("\n").filter((line) => {
    const m = /^(`{3,})/.exec(line);
    if (open) { if (m && m[1].length >= open && /^`+$/.test(line)) open = null; return false; }
    if (m) { open = m[1].length; return false; }
    return true;
  });
}
/** The records of a file: id -> { title, header, labels, branch, entrypoints, sinks }. */
function records(content, mark) {
  const found = new Map();
  let r = null;
  for (const line of proseLines(content)) {
    const head = new RegExp(`^${mark} ([A-Z]+\\d+) \u2014 (.*)$`).exec(line);
    if (head) { r = { title: head[2], labels: [], branch: null, severity: null, fingerprint: null, answer: null, entrypoints: 0, sinks: 0, duplicate: found.has(head[1]) }; found.set(head[1], r); continue; }
    if (/^#{1,6} /.test(line)) { r = null; continue; }
    if (!r) continue;
    const l = /^(?:- )?\*\*([^*]+):\*\*(.*)$/.exec(line);
    if (l) { r.labels.push(l[1]); if (l[1] === "Fix-branch") r.branch = l[2].trim(); if (l[1] === "Fingerprint") r.fingerprint = l[2].trim().replace(/`/g, ""); if (l[1] === "Antwoord eigenaar") r.answer = l[2].trim(); }
    const s = /\u00b7 (?:severity|impact|gevolg) \*\*(\w+)\*\*/.exec(line);
    if (s && !r.severity) r.severity = s[1];
    if (/^\d+\. `entrypoint` /.test(line)) r.entrypoints += 1;
    if (/^\d+\. `sink` /.test(line)) r.sinks += 1;
  }
  return found;
}
/** The answers in a WORKFLOWS.md: fingerprint -> { answer, note }. Throws for a text that is no answer: it must not count as "no answer". */
function ownerAnswers(markdown) {
  const answers = new Map();
  for (const [id, r] of records(markdown, "##")) {
    const answer = answerOf(r.answer);
    if (answer === undefined) throw new Error(`${id}: the answer of the owner must start with "bedoeld" or "onbedoeld": ${JSON.stringify(gate.cleanText(r.answer, 200))}`);
    if (answer === null) continue;
    if (!r.fingerprint) throw new Error(`${id}: an answer without a fingerprint`);
    if (answers.has(r.fingerprint)) throw new Error(`${id}: more than one record has the fingerprint ${r.fingerprint}`);
    answers.set(r.fingerprint, { answer, note: gate.cleanText(r.answer, 2000).replace(/^[`*_\s]*(?:on)?bedoeld[`*_\s.,:;\u2014-]*/i, "") });
  }
  return answers;
}
const splitRow = (line) => line.replace(/^\| | \|$/g, "").split(/(?<!\\) ?\| ?/).map((x) => x.replace(/\\\|/g, "|"));
const plain = (value) => String(value).replace(/\\\|/g, "|");

function check(files, d) {
  const errors = [];
  const same = (what, a, b) => { if (plain(a) !== plain(b)) errors.push(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
  const ids = (what, a, b) => { same(what, [...a].sort().join(" "), [...b].sort().join(" ")); };
  const sections = {};
  let section = "";
  for (const line of proseLines(files["REPORT.md"])) { const m = /^## (\d+)\. /.exec(line); if (m) section = m[1]; (sections[section] = sections[section] || []).push(line); }
  const rows = (n) => (sections[n] || []).filter((l) => /^\| [A-Z]+\d+ \|/.test(l)).map(splitRow);
  const details = records(files["FINDINGS-DETAIL.md"], "##");
  const short = records(files["REPORT.md"], "###");
  const leads = records(files["NEEDS-VALIDATION.md"], "##");
  const ofKind = (map, re) => [...map.keys()].filter((k) => re.test(k));
  const table = new Map(rows(3).map((r) => [r[0], r]));
  const leadTable = new Map(rows(5).map((r) => [r[0], r]));
  const fixed = new Map(rows(6).map((r) => [r[0], r]));
  ids("F records of REPORT.md section 3 and FINDINGS-DETAIL.md", table.keys(), ofKind(details, /^F/));
  ids("F records of REPORT.md section 4 and FINDINGS-DETAIL.md", ofKind(short, /^F/), ofKind(details, /^F/));
  ids("NV records of REPORT.md section 5 and NEEDS-VALIDATION.md", leadTable.keys(), leads.keys());
  ids("X records of REPORT.md section 6 and FINDINGS-DETAIL.md", fixed.keys(), ofKind(details, /^X/));
  // The records of the audit data. X records are added by hand in a merge with another audit, and so can F and NV records be.
  for (const f of d.findings) if (!details.has(f.id)) errors.push(`${f.id} of the audit data is not in FINDINGS-DETAIL.md`);
  for (const n of d.leads) if (!leads.has(n.id)) errors.push(`${n.id} of the audit data is not in NEEDS-VALIDATION.md`);
  const complete = (id, r, kind) => {
    if (r.duplicate) errors.push(`${id}: more than one record has this id`);
    same(`${id}: labels`, r.labels.join(", "), LABELS[kind].join(", "));
    if (kind !== "NV" && kind !== "BNV" && (r.entrypoints !== 1 || r.sinks !== 1)) errors.push(`${id}: the trace has ${r.entrypoints} entrypoints and ${r.sinks} sinks, not one of each`);
  };
  for (const [id, r] of details) {
    complete(id, r, "F");
    const row = table.get(id);
    const s = short.get(id);
    if (row) { same(`${id}: title in section 3`, row[2], r.title); same(`${id}: severity in section 3`, row[1], `**${r.severity}**`); same(`${id}: Fix-branch in section 3`, row[7], r.branch); }
    if (s) { same(`${id}: title and severity in section 4`, s.title, `${r.title} (${r.severity})`); same(`${id}: Fix-branch in section 4`, s.branch, r.branch); }
  }
  for (const [id, r] of leads) { complete(id, r, "NV"); if (leadTable.has(id)) same(`${id}: title in section 5`, leadTable.get(id)[1], r.title); }
  const found = [...details].filter(([id]) => /^F/.test(id)).map(([, r]) => r);
  const summary = (sections[2] || []).join(" ");
  for (const s of SEVERITIES) { const n = count(found, (r) => r.severity, s); if (n && !new RegExp(`\\b${n} (?:\\*\\*)?${s}\\b`).test(summary)) errors.push(`REPORT.md section 2 does not give the count "${n} ${s}"`); }
  if (d.bugs) {
    const b = files["BUGS.md"] ? records(files["BUGS.md"], "##") : new Map();
    if (!files["BUGS.md"]) errors.push("the bug round was on, but there is no BUGS.md");
    ids("records of BUGS.md and bugs.json", b.keys(), [...d.bugs.confirmed, ...d.bugs.leads].map((x) => x.id));
    for (const [id, r] of b) complete(id, r, /^BNV/.test(id) ? "BNV" : "B");
    for (const x of [...d.bugs.confirmed, ...d.bugs.leads]) if (b.has(x.id)) same(`${x.id}: title`, b.get(x.id).title, x.title);
    if (d.bugs.round.status !== "skipped") for (const name of ["REPORT.md", "BUGS.md"]) if (files[name] && !files[name].includes(bugCounts(d.bugs))) errors.push(`${name} does not give the counts of bugs.json: ${bugCounts(d.bugs)}`);
  } else if (files["BUGS.md"]) errors.push("there is a BUGS.md, but the bug round was off");
  if (d.flows) {
    const all = [...d.flows.proven, ...d.flows.leads];
    const w = files["WORKFLOWS.md"] ? records(files["WORKFLOWS.md"], "##") : new Map();
    if (!files["WORKFLOWS.md"]) errors.push("the workflow round was on, but there is no WORKFLOWS.md");
    ids("records of WORKFLOWS.md and workflows.json", w.keys(), all.map((x) => x.id));
    for (const x of all) {
      const r = w.get(x.id);
      if (!r) continue;
      complete(x.id, r, x.verdict === "needs_validation" ? "WNV" : x.verdict);
      same(`${x.id}: title`, r.title, x.title);
      same(`${x.id}: fingerprint`, r.fingerprint, x.source);
      if (x.impact) same(`${x.id}: gevolg`, r.severity, x.impact.score);
      // The owner fills in the answer after the report is written: each valid answer is right.
      if (answerOf(r.answer) === undefined) errors.push(`${x.id}: the answer of the owner must start with "bedoeld" or "onbedoeld"`);
    }
    if (d.flows.round.status !== "skipped") for (const name of ["REPORT.md", "WORKFLOWS.md"]) if (files[name] && !files[name].includes(flowCounts(d.flows))) errors.push(`${name} does not give the counts of workflows.json: ${flowCounts(d.flows)}`);
  } else if (files["WORKFLOWS.md"]) errors.push("there is a WORKFLOWS.md, but the workflow round was off");
  return errors;
}

// ---- command line -----------------------------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = { out: null, project: null, run: null, date: null, answers: null, check: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--help" || argv[i] === "-h") return { ...opts, help: true };
    if (argv[i] === "--check") { opts.check = true; continue; }
    const key = { "--out": "out", "--project": "project", "--run": "run", "--date": "date", "--answers": "answers" }[argv[i]];
    if (!key || i + 1 >= argv.length) throw new Error(`unknown argument ${argv[i]}`);
    opts[key] = argv[i += 1];
  }
  if (opts.answers !== null) {
    if (opts.out !== null || opts.check) throw new Error("--answers goes alone");
    return opts;
  }
  if (!opts.out) throw new Error("--out is required");
  if (opts.date === null) opts.date = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) throw new Error("--date must be YYYY-MM-DD");
  return opts;
}

function main(argv) {
  try {
    const opts = parseArgs(argv);
    if (opts.help) { process.stdout.write(fs.readFileSync(__filename, "utf8").split("*/")[0].replace(/^[\s\S]*?\/\*\*/, "").replace(/^ \* ?/gm, "")); return 0; }
    if (opts.answers !== null) {
      process.stdout.write(`${JSON.stringify(Object.fromEntries(ownerAnswers(fs.readFileSync(opts.answers, "utf8"))), null, 2)}\n`);
      return 0;
    }
    const d = load(opts);
    const names = ["REPORT.md", "FINDINGS-DETAIL.md", "NEEDS-VALIDATION.md", "BUGS.md", "WORKFLOWS.md"];
    if (opts.check) {
      const files = {};
      for (const name of names) { const file = path.join(opts.out, name); if (fs.existsSync(file)) files[name] = fs.readFileSync(file, "utf8"); else if (name !== "BUGS.md" && name !== "WORKFLOWS.md") throw new Error(`${name} does not exist in ${opts.out}`); }
      const errors = check(files, d);
      for (const e of errors) process.stderr.write(`ERROR: ${e}\n`);
      process.stderr.write(errors.length ? `owner-report: ${errors.length} differences\n` : "owner-report: the files agree\n");
      return errors.length ? 1 : 0;
    }
    const files = render(d);
    const exists = names.filter((name) => fs.existsSync(path.join(opts.out, name)));
    if (exists.length) throw new Error(`${exists.join(", ")} exist in ${opts.out}: move them away first; owners write the state of each fix and their answers into them`);
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(opts.out, name), content, { flag: "wx", mode: 0o600 });
    process.stderr.write(`owner-report: ${Object.keys(files).join(", ")}: ${d.findings.length} F (${severityCounts(d)}), ${d.leads.length} NV, 0 X, ${d.rejected.length} rejected${d.bugs ? `; bugs: ${d.bugs.confirmed.length} B, ${d.bugs.leads.length} BNV, ${d.bugs.rejected} rejected` : ""}${d.flows ? `; workflows: ${d.flows.proven.length} W, ${d.flows.leads.length} WNV, ${d.flows.rejected} rejected` : ""}\n`);
    return 0;
  } catch (error) { process.stderr.write(`owner-report: ${error.message}\n`); return 2; }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { check, load, ownerAnswers, parseArgs, render };
