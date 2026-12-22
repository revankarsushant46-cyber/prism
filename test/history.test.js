const { test } = require("node:test");
const assert = require("node:assert/strict");
const { auditHistory, initial, update } = require("../src/state");
const { demo } = require("../src/review");

const save = (s, csv, who = "engineer") =>
  update(s, { type: "save", version: s.version, csv }, who);

test("audit events record revision number, verification notes, and check snapshots", () => {
  let s = save(initial(), demo.fix, "alice");
  s = update(
    s,
    {
      type: "review",
      version: s.version,
      domain: "power",
      note: "Verified 900 mA headroom against peak load.",
    },
    "bob",
  );
  const audit = auditHistory(s);
  assert.equal(audit.revision, 1);
  assert.equal(audit.entries[0].revision, 1);
  assert.equal(audit.entries[0].label, "Review · Electrical");
  assert.equal(
    audit.entries[0].detail,
    "Verified 900 mA headroom against peak load.",
  );
  assert.equal(audit.entries[0].checks.length, 3);
  assert.match(audit.entries[0].checks[0], /800 \/ 900 mA \(pass\)/);
});

test("approval is marked current until a new BOM revision supersedes and revokes it", () => {
  let s = save(initial(), demo.fix, "alice");
  for (const domain of ["power", "thermal", "mechanical"])
    s = update(
      s,
      {
        type: "review",
        version: s.version,
        domain,
        note: "Verified " + domain,
      },
      "bob",
    );
  s = update(s, { type: "approve", version: s.version, csv: s.bom }, "carol");

  const approvedAudit = auditHistory(s);
  assert.equal(approvedAudit.approved, true);
  assert.equal(approvedAudit.activeApproval?.who, "carol");
  assert.equal(approvedAudit.entries[0].approvalStatus, "current");

  // Save an overloaded BOM — must revoke prior approval and mark old approval superseded
  const next = save(s, demo.b, "dave");
  const revokedAudit = auditHistory(next);
  assert.equal(revokedAudit.approved, false);
  assert.equal(revokedAudit.activeApproval, null);
  assert.ok(
    revokedAudit.entries[0].invalidated.includes("Prior approval revoked"),
  );
  assert.ok(
    revokedAudit.entries[0].invalidated.some((msg) => /Reopened:/.test(msg)),
  );
  const priorApproval = revokedAudit.entries.find((e) => e.kind === "approve");
  assert.equal(priorApproval.approvalStatus, "superseded");
});

test("auditHistory gracefully handles legacy events without revision or checks fields", () => {
  const legacy = {
    ...initial(),
    version: 2,
    revision: 1,
    events: [
      {
        who: "legacy-user",
        at: "2026-12-01T10:00:00.000Z",
        type: "approve",
        version: 2,
        state: "Approved",
      },
      {
        who: "legacy-user",
        at: "2026-12-01T09:50:00.000Z",
        type: "save",
        version: 1,
        state: "Review required",
      },
    ],
  };
  const audit = auditHistory(legacy);
  assert.equal(audit.entries.length, 2);
  assert.equal(audit.entries[0].revision, 1);
  assert.equal(audit.entries[0].approvalStatus, "superseded");
  assert.deepEqual(audit.entries[0].checks, []);
  assert.deepEqual(audit.entries[0].invalidated, []);
});

function signedBoard() {
  let s = save(initial(), demo.fix);
  for (const domain of ["power", "thermal", "mechanical"])
    s = update(
      s,
      { type: "review", version: s.version, domain, note: "Checked " + domain },
      "reviewer",
    );
  return update(
    s,
    { type: "approve", version: s.version, csv: s.bom },
    "approver",
  );
}

test("approval cannot be repeated even with an up-to-date version", () => {
  const s = signedBoard();
  assert.throws(
    () =>
      update(s, { type: "approve", version: s.version, csv: s.bom }, "another"),
    /already approved/i,
  );
});

test("active reviews keep their original revision, notes and checks after history rolls over", () => {
  let s = signedBoard();
  for (let i = 0; i < 50; i++) s = save(s, demo.fix);
  const audit = auditHistory(s);
  assert.equal(audit.entries.length, 33);
  assert.equal(audit.reviewsDone, 3);
  assert.equal(audit.truncated, true);
  for (const domain of ["power", "thermal", "mechanical"]) {
    const events = audit.entries.filter((e) => e.type === "review · " + domain);
    assert.equal(events.length, 1);
    assert.equal(events[0].revision, 1);
    assert.equal(events[0].detail, "Checked " + domain);
    assert.equal(events[0].checks.length, 3);
  }
  const reset = update(s, { type: "reset", version: s.version }, "owner");
  assert.equal(reset.events.length, 30);
  assert.equal(auditHistory(reset).reviewsDone, 0);
});
test("missing legacy events recover saved notes without inventing revision evidence", () => {
  const s = signedBoard();
  s.events = s.events.filter((e) => !e.type.startsWith("review"));
  const audit = auditHistory(s);
  assert.equal(audit.recovered.length, 3);
  assert.ok(audit.recovered.some((line) => line.includes("Checked thermal")));
  assert.equal(audit.entries.length, 2);
});
