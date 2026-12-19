const { test } = require("node:test");
const assert = require("node:assert/strict");
const { review, analyze, demo } = require("../src/review");
const a = "Reference,MPN,Load_mA,Limit_mA\nU1,REG-A,,1000\nU2,MCU,800,";
const b = a.replace("REG-A", "REG-B").replace("1000", "700");
const c = b.replace("700", "900");
const cases = [
  [a, "PASS"],
  [b, "OVERLOAD"],
  [c, "REVIEW"],
  [c, "PASS", c],
  [c, "REVIEW", b],
  [a.replace("800", ""), "UNKNOWN"],
  [a.replace("800", "-1"), "INVALID"],
  [a.replace("U2", "U1"), "INVALID"],
  [a.replace("800", "1000"), "PASS", a.replace("800", "1000")],
  [a.replace("MCU", '"MCU,2"'), "REVIEW"],
  [a.replace("800", "0"), "REVIEW"],
  [b, "OVERLOAD", b],
  [a.split("\n")[0], "INVALID"],
  [a.replace("800", "Infinity"), "INVALID"],
  [a.replace("U2", "U3"), "REVIEW"],
  [a.replace("1000", ""), "UNKNOWN"],
  [a.replace("MCU", ""), "UNKNOWN"],
  [a.replace("800", "800,1"), "INVALID"],
];

const reordered = a
  .split("\n")
  .map((r, i, s) => (i ? s[3 - i] : r))
  .join("\r\n");
const multi = a + "\nU3,RADIO,201,";
const checks = [
  [reordered, "PASS"],
  [multi, "OVERLOAD"],
  [a.replace("800", "0800"), "PASS"],
  [a.replace("1000", "0"), "INVALID"],
  [a.replace("MCU", "  "), "UNKNOWN"],
  [a.replace("U1", "VR1"), "INVALID"],
  [a.replace("800", "1.5"), "INVALID"],
  [a.replace("800", "9007199254740992"), "INVALID"],
  [a.replace("MCU", '"bad'), "INVALID"],
  [a.replace("800", "1") + "\nR1,X,9007199254740991,", "INVALID"],
];

for (const [i, [input, want, approved = a]] of [...cases, ...checks].entries())
  test("BOM " + (i + 1) + " " + want, () =>
    assert.equal(review(a, input, approved).status, want),
  );
test("demo fails current, passes mass and temperature", () => {
  const r = analyze(demo.a, demo.b);
  assert.deepEqual(
    r.checks.map((x) => x.status),
    ["fail", "pass", "pass"],
  );
  assert.deepEqual(r.changed, ["U1"]);
});
test("corrected design requires approval", () => {
  assert.equal(analyze(demo.a, demo.fix).state, "Review required");
  assert.equal(analyze(demo.a, demo.fix, demo.fix).state, "Approved");
});
test("mass change invalidates approval", () => {
  const csv = demo.fix.replace(",12,", ",112,");
  assert.equal(analyze(demo.a, csv, demo.fix).checks[1].status, "fail");
});
test("missing thermal data holds release", () => {
  assert.equal(analyze(a, a, a).state, "Data needed");
});
test("excess heat blocks approval", () => {
  assert.equal(
    analyze(demo.a, demo.fix.replace(",1.2,", ",5,")).checks[2].status,
    "fail",
  );
});
const { initial, update } = require("../src/state");
test("blocked and stale sign-offs rejected", () => {
  const first = initial();
  assert.throws(() =>
    update(first, { type: "approve", version: 0, csv: first.bom }, "me"),
  );
  const fixed = update(
    first,
    { type: "save", version: 0, csv: demo.fix },
    "me",
  );
  assert.throws(() =>
    update(fixed, { type: "approve", version: 0, csv: demo.fix }, "me"),
  );
  const verified = ["power", "thermal", "mechanical"].reduce(
    (s, domain) =>
      update(
        s,
        { type: "review", version: s.version, domain, note: "checked" },
        "me",
      ),
    fixed,
  );
  const ok = update(
    verified,
    { type: "approve", version: verified.version, csv: demo.fix },
    "me",
  );
  assert.equal(ok.events[0].state, "Approved");
  assert.equal(
    update(ok, { type: "save", version: ok.version, csv: demo.b }, "me")
      .approved,
    null,
  );
});
