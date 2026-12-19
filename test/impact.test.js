const { test } = require("node:test");
const assert = require("node:assert/strict");
const { initial, update } = require("../src/state");
const { demo } = require("../src/review");
const { impact, summary } = require("../src/impact");
const save = (state, csv) =>
  update(state, { version: state.version, type: "save", csv }, "Reviewer");
const fixed = save(initial(), demo.fix);
const mark = (state, domain) =>
  update(
    state,
    {
      version: state.version,
      type: "review",
      domain,
      note: "Verified against test sheet",
    },
    "Reviewer",
  );
test("U1 change prompts physical, thermal and electrical checks", () => {
  assert.deepEqual(
    impact(fixed).map((x) => x.id),
    ["power", "thermal", "mechanical"],
  );
});
test("only firmware-relevant digital changes prompt firmware review", () => {
  assert.ok(
    impact(save(fixed, demo.a.replace("MCU-32", "MCU-64"))).some(
      (x) => x.id === "firmware",
    ),
  );
});
test("failed power cannot be signed", () =>
  assert.throws(() => mark(initial(), "power")));
test("approval blocked when reviews are outstanding", () =>
  assert.throws(() =>
    update(fixed, { type: "approve", version: 1, csv: fixed.bom }, "Reviewer"),
  ));
test("thermal edit reopens thermal only", () => {
  const signed = mark(mark(mark(fixed, "power"), "thermal"), "mechanical");
  const next = save(signed, demo.fix.replace("1.2,40", "1.3,40"));
  assert.deepEqual(
    impact(next)
      .filter((x) => !x.done)
      .map((x) => x.id),
    ["thermal"],
  );
  assert.equal(summary(next).state, "Review required");
});
