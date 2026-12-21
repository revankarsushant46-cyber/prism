const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { initial, update } = require("../src/state");
const { summary } = require("../src/impact");
const { checklist, decision } = require("../src/release");
const { placements } = require("../src/studio");
const dir = "examples/dual-battery-pdb/";
const file = (n) => fs.readFileSync(dir + n, "utf8");
const revisions = [
  "rev-a-baseline.csv",
  "rev-b-overload.csv",
  "rev-c-fixed.csv",
].map(file);
test("PDB mass includes both packs and Rev B only fails upstream", () => {
  const rules = JSON.parse(file("constraints.json"));
  for (const [i, csv] of revisions.entries()) {
    const s = update(
      initial(),
      {
        type: "save",
        version: 0,
        base: revisions[0],
        csv,
        positions: file("placement.csv"),
        rules,
      },
      "engineer",
    );
    const r = summary(s);
    assert.deepEqual(
      r.checks.map((c) => c.status),
      [i === 1 ? "fail" : "pass", "pass", "pass"],
    );
    assert.equal(r.checks[1].value.toFixed(1), ["235.3", "236.3", "248.3"][i]);
    assert.equal(r.checks[0].value.toFixed(2), i ? "3648.80" : "2750.48");
    assert.equal(placements(s.positions).length, 15);
    assert.equal(checklist(s).ready, decision(s).result);
  }
});
test("release evidence includes signed margins, saved limits and revision, no account identifiers", () => {
  const { evidence } = require("../src/evidence");
  const s = update(
    initial(),
    { type: "save", version: 0, csv: initial().bom },
    "private-account",
  );
  const ev = evidence(s, summary(s));
  assert.equal(ev.revision, 1);
  assert.equal(ev.checks[0].margin, -100);
  assert.equal(ev.checks[0].percentOver, 14.29);
  assert.equal(ev.rules.ambient, 25);
  assert.equal(ev.approvedAt, null);
  assert.ok(!JSON.stringify(ev).includes("private-account"));
});
test("approval timestamp follows the exact approved revision", () => {
  const { evidence } = require("../src/evidence");
  let s = initial();
  const apply = (op) => (s = update(s, { version: s.version, ...op }, "dev"));
  apply({ type: "save", csv: require("../src/review").demo.fix });
  for (const domain of ["power", "mechanical", "thermal"])
    apply({ type: "review", domain, note: "reviewed" });
  apply({ type: "approve", csv: s.bom });
  assert.equal(evidence(s, summary(s)).approvedAt, s.events[0].at);
  apply({ type: "save", csv: s.bom });
  assert.equal(evidence(s, summary(s)).approvedAt, null);
});
