const { test } = require("node:test");
const assert = require("node:assert/strict");
const { initial, update } = require("../src/state");
const { demo } = require("../src/review");
const { example } = require("../src/rails");
const { checklist, decision, plan, explain } = require("../src/release");
const save = (s, csv) =>
  update(s, { type: "save", version: s.version, csv }, "test");
test("no board or unreadable data cannot release", () => {
  for (const b of [undefined, {}, initial()])
    assert.equal(decision(b).result, false);
});
test("evidence includes input power and voltage, not summed loads", () => {
  const b = save(initial(), example);
  assert.match(explain(b)[0].lines.join(" "), /8.667 W.*6 V.*1,444.444 mA/);
  assert.match(decision(b).errorMessage, /BT1/);
});
test("work plan excludes completed reviews and keeps stable revision", () => {
  const s = save(initial(), demo.fix);
  const next = update(
    s,
    { type: "review", version: 1, domain: "power", note: "Checked" },
    "user",
  );
  assert.equal(plan(next).length, 2);
  assert.equal(plan(next)[0].revision, plan(s)[0].revision);
  assert.equal(decision(next).result, false);
});
test("only a current final sign-off passes", () => {
  let s = save(initial(), demo.fix);
  for (const domain of ["power", "thermal", "mechanical"])
    s = update(
      s,
      { type: "review", version: s.version, domain, note: "checked" },
      "tester",
    );
  assert.equal(decision(s).result, false);
  s = update(s, { type: "approve", version: s.version, csv: s.bom }, "tester");
  assert.equal(decision(s).result, true);
  assert.equal(decision(save(s, demo.b)).result, false);
  assert.equal(decision({ ...s, reviews: {} }).result, false);
});
const { locked, createReviews } = require("../src/jira");
function fixture() {
  const saved = save(initial(), demo.fix),
    posts = [],
    values = new Map();
  const kvs = {
    get: async (k) => values.get(k),
    set: async (k, v, options) => {
      if (options?.keyPolicy === "FAIL_IF_EXISTS" && values.has(k))
        throw Error();
      values.set(k, v);
    },
    delete: async (k) => values.delete(k),
  };
  const request = async (url, opt) => {
    const json = (data) => ({ ok: true, json: async () => data });
    if (opt) {
      posts.push(JSON.parse(opt.body));
      return json({ key: "HW-" + posts.length });
    }
    return url.includes("createmeta")
      ? json({ issueTypes: [{ id: "8", subtask: true }] })
      : json({
          fields: { project: { id: "10" }, issuetype: {}, subtasks: [] },
        });
  };
  return {
    id: 123,
    posts,
    kvs,
    request,
    current: saved,
    route: (s, id) => s.join(id),
    op: { version: 1, domains: ["power", "thermal"] },
  };
}
test("server builds selected Jira tasks and reuses receipts", async () => {
  const f = fixture();
  const r = await createReviews(f);
  assert.equal(r.results.length, 2);
  assert.equal(f.posts[0].fields.parent.id, "123");
  assert.match(f.posts[0].fields.summary, /electrical/);
  assert.equal(f.posts[0].fields.description.type, "doc");
  await createReviews(f);
  assert.equal(f.posts.length, 2);
});
test("stale or unrecognized requests make no Jira writes", async () => {
  const f = fixture();
  f.op.version = 0;
  await assert.rejects(createReviews(f));
  f.op.version = 1;
  f.op.domains = ["other"];
  await assert.rejects(createReviews(f));
  assert.equal(f.posts.length, 0);
});
test("overlapping issue updates rejected and lock released after failure", async () => {
  const { kvs } = fixture();
  await locked(kvs, 4, () => assert.rejects(locked(kvs, 4, () => 1)));
  await assert.rejects(
    locked(kvs, 4, () => {
      throw Error("write failed");
    }),
  );
  assert.equal(await locked(kvs, 4, () => 2), 2);
});

test("checklist locks all stages when board is missing or unreadable", () => {
  for (const b of [undefined, {}]) {
    const c = checklist(b);
    assert.equal(c.ready, false);
    assert.equal(c.completed, 0);
    assert.equal(c.total, 3);
    assert.deepEqual(
      c.stages.map((st) => st.status),
      ["fail", "locked", "locked"],
    );
  }
});

test("checklist blocks stage 1 on overloaded rail and locks approval", () => {
  const c = checklist(save(initial(), example));
  assert.equal(c.ready, false);
  assert.equal(c.stages[0].status, "fail");
  assert.match(c.stages[0].detail, /BT1/);
  assert.equal(c.stages[2].status, "locked");
});

test("checklist marks stage 1 pending when engineering inputs are missing", () => {
  const missingThermal = [
    "Reference,MPN,Load_mA,Limit_mA,Mass_g,Loss_W,Theta_C_W",
    "U1,REG-900,,900,10,1.8,",
    "U2,MCU-32,280,,18,,",
  ].join("\n");
  const c = checklist(save(initial(), missingThermal));
  assert.equal(c.ready, false);
  assert.equal(c.stages[0].status, "pending");
  assert.equal(c.stages[2].status, "locked");
});

test("checklist passes stage 1 while discipline reviews remain pending", () => {
  let s = save(initial(), demo.fix);
  let c = checklist(s);
  assert.deepEqual(
    c.stages.map((st) => st.status),
    ["pass", "pending", "locked"],
  );
  assert.equal(c.completed, 1);

  s = update(
    s,
    { type: "review", version: s.version, domain: "power", note: "Checked" },
    "tester",
  );
  c = checklist(s);
  assert.equal(c.stages[1].status, "pending");
  assert.match(c.stages[1].detail, /1 \/ 3 complete/);
  assert.equal(c.stages[2].status, "locked");
});

test("checklist transitions from ready to approved and re-locks on new revision", () => {
  let s = save(initial(), demo.fix);
  for (const domain of ["power", "thermal", "mechanical"])
    s = update(
      s,
      { type: "review", version: s.version, domain, note: "checked" },
      "tester",
    );

  const before = checklist(s);
  assert.deepEqual(
    before.stages.map((st) => st.status),
    ["pass", "pass", "ready"],
  );
  assert.equal(before.completed, 2);
  assert.equal(before.ready, false);

  s = update(s, { type: "approve", version: s.version, csv: s.bom }, "tester");
  const approved = checklist(s);
  assert.deepEqual(
    approved.stages.map((st) => st.status),
    ["pass", "pass", "pass"],
  );
  assert.equal(approved.completed, 3);
  assert.equal(approved.ready, true);

  const stale = checklist(save(s, demo.b));
  assert.equal(stale.ready, false);
  assert.equal(stale.stages[0].status, "fail");
  assert.equal(stale.stages[2].status, "locked");
});
