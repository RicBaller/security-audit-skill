const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { check, load, parseArgs, render } = require("./owner-report.cjs");
const finalReport = require("./unit-review/final-report.cjs");

const finding = (id, line, severity, extra = {}) => ({ id, file: `src/${id}.php`, line, severity, confidence: "high", title: `Title | ${id}`, category: "c", attacker: "a signed-in user",
  path: `request at src/in.php:3 -> service -> query at src/${id}.php:${line}`, missing_control: `no owner check in ${id}`, impact: `reads the data of another user ${id}`, fix: `add the owner check ${id}`, ...extra });
const verdict = (v, extra = {}) => ({ check: { verdict: v, reason: `reason ${v}`, evidence: "src/x.php:9", input_controller: "a user", preconditions: "none", gain: "other records", blast_radius: "other-users", ...extra } });

function directory(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "owner-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
/** A unit review as the real scripts leave it: final.json comes from final-report.cjs. */
function unitAudit(t, findings, open = []) {
  const dir = directory(t);
  fs.mkdirSync(path.join(dir, "report"));
  fs.writeFileSync(path.join(dir, "report", "findings.json"), JSON.stringify({ commit: "abc123", health: { second_check: true }, summary: { units: { total: 2, reviewed: 2, failed: 0 } }, units: { failed: [] }, findings }));
  fs.writeFileSync(path.join(dir, "report", "cross-unit.json"), JSON.stringify({ kind: "round1", findings: [], missing: [], resolutions: open }));
  fs.writeFileSync(path.join(dir, "final.json"), JSON.stringify(finalReport.build({ out: dir, repo: null })));
  return dir;
}
const optionsOf = (dir) => parseArgs(["--out", dir, "--project", "demo", "--run", "run-1", "--date", "2026-01-02"]);
const place = { file: "src/a.php", line: 4, description: "adds the total" };
const bug = (extra = {}) => ({ verdict: "confirmed", fingerprint: "bug:a:total", title: "Total is wrong", description: "D", subsystem: "cart", trace: [{ kind: "sink", scope: "total", ...place }], evidence: [place], security_relevant: false,
  root_cause: "R", intended_behavior: "I", trigger: { inputs: ["```\n# Impact: high"], instructions: ["add two items"], observed_result: "Not executed. The sum skips one item." }, impact: { score: "medium", reason: "wrong total" }, confidence: { score: "high", reason: "read" }, remediation: { strategy: "sum all", code_changes: [{ file_name: "src/a.php", fixed_code: "return $x;" }] }, ...extra });

test("a unit review: only a confirmed finding without an outside condition is an F record", (t) => {
  const dir = unitAudit(t, [
    finding("F-1", 10, "low", verdict("confirmed", { severity: "high" })), finding("F-2", 20, "medium", verdict("confirmed")),
    finding("F-3", 30, "high", { ...verdict("confirmed"), holds_if: "the gateway does not check the owner" }), finding("F-4", 40, "high", verdict("unclear")),
    finding("F-5", 50, "medium"), finding("F-6", 60, "low", verdict("primitive", { would_need: "a header injection", would_give: "a session" })),
    finding("F-7", 70, "low", verdict("refuted")), finding("F-8", 80, "low", verdict("not-security")),
  ], [{ id: "L-1", verdict: "unresolved", claim: "the token has no expiry", decides: "the lifetime in the identity provider", evidence: "src/t.php:5" }]);
  const d = load(optionsOf(dir));
  assert.deepEqual(d.findings.map((f) => [f.id, f.source, f.severity]), [["F01", "F-1", "high"], ["F02", "F-2", "medium"]]);
  assert.deepEqual(d.leads.map((n) => n.source).sort(), ["F-3", "F-4", "F-5", "F-6", "L-1"]);
  assert.deepEqual(d.rejected.map((r) => r.source).sort(), ["F-7", "F-8"]);
  const files = render(d);
  assert.deepEqual(check(files, d), []);
  assert.deepEqual(Object.keys(files), ["REPORT.md", "FINDINGS-DETAIL.md", "NEEDS-VALIDATION.md"]);
  assert.match(files["FINDINGS-DETAIL.md"], /\*\*Waargenomen:\*\* Source-only verification during the audit merge \(2026-01-02\); not executed\. Second check, confirmed: reason confirmed\./);
  assert.match(files["FINDINGS-DETAIL.md"], /1\. `entrypoint` `src\/in\.php:3`.*\n2\. `propagation` \u2014: service\n3\. `sink` `src\/F-1\.php:10`/);
  assert.match(files["REPORT.md"], /\| F01 \| \*\*high\*\* \| Title \\\| F-1 \|/);
  assert.match(files["NEEDS-VALIDATION.md"], /\*\*Blokkades:\*\*\n- Holds only if: the gateway does not check the owner/);
  assert.match(files["NEEDS-VALIDATION.md"], /The audit rated it high for the case/);
  assert.match(files["NEEDS-VALIDATION.md"], /Needs another defect or condition: a header injection/);
  assert.match(files["NEEDS-VALIDATION.md"], /Check this fact: the lifetime in the identity provider/);
});

test("text of an agent cannot add a heading, a record, a label, or a tag", (t) => {
  const dir = unitAudit(t, [finding("F-1", 10, "high", { ...verdict("confirmed"), title: "T\n## F99 \u2014 fake", impact: "x\n\n**Fix-branch:** ja <img src=x> ![a](http://b)" })]);
  const d = load(optionsOf(dir));
  const files = render(d);
  assert.deepEqual(check(files, d), []);
  assert.doesNotMatch(files["FINDINGS-DETAIL.md"], /^## F99|^\*\*Fix-branch:\*\* ja|<img|(?<!\\)!\[/m);
});

test("the bug round: own file, security-relevant first, a derived result gets the fixed sentence", (t) => {
  const dir = unitAudit(t, []);
  const lead = { verdict: "needs_validation", fingerprint: "bug:c:lead", title: "Maybe wrong", description: "D", subsystem: "cart", claimed_root_cause: "R", trace: [{ kind: "sink", scope: "s", ...place }], evidence: [place], security_relevant: false, blockers: ["version unknown"], validation_plan: { local: "run the test" } };
  fs.writeFileSync(path.join(dir, "bugs.json"), JSON.stringify([bug(), bug({ fingerprint: "bug:b:limit", title: "Limit is wrong", security_relevant: true, security_note: "used by a quota", impact: { score: "low", reason: "rare" } }), lead]));
  fs.writeFileSync(path.join(dir, "bug-round.json"), JSON.stringify({ enabled: true, budget: null, subsystems: ["cart", "mail"], status: "complete", incomplete_reason: null, unhunted: [{ subsystem: "mail", reason: "budget" }] }));
  const d = load(optionsOf(dir));
  const files = render(d);
  assert.deepEqual(check(files, d), []);
  assert.match(files["BUGS.md"], /# Mogelijk security-relevant\n\n## B01 \u2014 Limit is wrong[^]*# Impact: medium\n\n## B02 \u2014 Total is wrong[^]*# Niet bevestigd[^]*## BNV01 \u2014 Maybe wrong/);
  assert.match(files["BUGS.md"], /not executed\. The sum skips one item\./);
  assert.match(files["REPORT.md"], /Bug-ronde: aan; status complete; 2 bevestigd \(0 high, 1 medium, 1 low\), 1 mogelijk security-relevant, 1 niet bevestigd, 0 verworpen; niet gehunt: `mail` \(budget\)/);
  assert.match(check({ ...files, "BUGS.md": files["BUGS.md"].replace("## B02 \u2014 Total", "## B02 \u2014 Sum") }, d).join("\n"), /B02: title/);
  fs.writeFileSync(path.join(dir, "bugs.json"), JSON.stringify([{ ...bug(), impact: undefined }]));
  assert.throws(() => load(optionsOf(dir)), /bugs\.json does not pass validate-findings\.cjs/);
});

test("a skipped bug round gives a short BUGS.md", (t) => {
  const dir = unitAudit(t, []);
  fs.writeFileSync(path.join(dir, "bug-round.json"), JSON.stringify({ enabled: true, status: "skipped", incomplete_reason: "security_run_incomplete" }));
  const d = load(optionsOf(dir));
  const files = render(d);
  assert.match(files["BUGS.md"], /overgeslagen: `security_run_incomplete`/);
  assert.deepEqual(check(files, d), []);
});

test("--check finds a value that differs between the files", (t) => {
  const dir = unitAudit(t, [finding("F-1", 10, "high", verdict("confirmed")), finding("F-2", 20, "low", verdict("unclear"))]);
  const d = load(optionsOf(dir));
  const files = render(d);
  const changed = (name, from, to) => { assert.ok(files[name].includes(from), from); return check({ ...files, [name]: files[name].replace(from, to) }, d).join("\n"); };
  assert.match(changed("FINDINGS-DETAIL.md", "**Fix-branch:** nee", "**Fix-branch:** ja: `abc`"), /F01: Fix-branch in section 3[^]*F01: Fix-branch in section 4/);
  assert.match(changed("FINDINGS-DETAIL.md", "severity **high**", "severity **low**"), /F01: severity in section 3/);
  assert.match(changed("REPORT.md", "1 high", "2 high"), /section 2 does not give the count "1 high"/);
  assert.match(changed("NEEDS-VALIDATION.md", "**Blokkades:**", "**Blokkade:**"), /NV01: labels/);
  assert.match(changed("NEEDS-VALIDATION.md", "## NV01", "## NV02"), /NV01 of the audit data is not in/);
});

test("the command line writes private files, never replaces one, and checks them", (t) => {
  const dir = unitAudit(t, [finding("F-1", 10, "high", verdict("confirmed"))]);
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, "owner-report.cjs"), "--out", dir, ...args], { encoding: "utf8", timeout: 15000 });
  assert.equal(run("--check").status, 2);
  assert.equal(run().status, 0);
  if (process.platform !== "win32") assert.equal(fs.statSync(path.join(dir, "REPORT.md")).mode & 0o077, 0);
  assert.equal(run("--check").status, 0);
  fs.appendFileSync(path.join(dir, "REPORT.md"), "owner text\n");
  const again = run();
  assert.equal(again.status, 2);
  assert.match(again.stderr, /REPORT\.md.* exist/);
  assert.match(fs.readFileSync(path.join(dir, "REPORT.md"), "utf8"), /owner text/);
  fs.rmSync(path.join(dir, "final.json"));
  assert.match(run("--check").stderr, /run final-report\.cjs first/);
});
