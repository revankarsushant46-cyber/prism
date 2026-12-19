const { test } = require("node:test");
const assert = require("node:assert/strict");
const { demo, analyze } = require("../src/review");
const { flow } = require("../src/tree");
const data = analyze(demo.a, demo.b);
test("ranking and shares", () => {
  const f = flow(data.rows);
  assert.equal(f.branches[0].ref, "U3");
  assert.equal(f.branches[0].share, 43.75);
  assert.equal(f.margin, -100);
});
test("combined simulation never mutates board", () => {
  const f = flow(data.rows, { U3: 250, D1: 0 });
  assert.equal(f.margin, 60);
  assert.equal(flow(data.rows).total, 800);
});
test("missing current keeps total unknown", () =>
  assert.equal(
    flow(analyze(demo.a, demo.b.replace("350,,", " ,,")).rows).margin,
    null,
  ));
test("zero is a valid branch", () =>
  assert.equal(flow(data.rows, { U3: 0, U2: 0, U4: 0, D1: 0 }).total, 0));
test("baseline has 200 mA headroom", () =>
  assert.equal(flow(data.original).margin, 200));
test("reject invalid values", () =>
  assert.throws(() => flow(data.rows, { U2: -1 })));
