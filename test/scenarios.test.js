const test = require("node:test"),
  assert = require("node:assert/strict");
const { scenario, advice } = require("../src/scenarios");
const { analyze, demo } = require("../src/review");
const { example } = require("../src/rails");
const { initial } = require("../src/state");
test("compares actual swaps and load reduction without writing", () => {
  const s = initial(),
    r = analyze(s.base, s.bom),
    snapshot = JSON.stringify(r);
  const opts = advice(r, s).options;
  assert.deepEqual(
    opts.map((o) => o.checks[0].max - o.checks[0].value),
    [100, 200, 0],
  );
  assert.equal(opts[0].checks[2].value, 73);
  assert.equal(scenario(r, {}, 20, "U3").checks[0].value, 870);
  assert.equal(JSON.stringify(r), snapshot);
  assert.deepEqual(s, initial());
});
test("multi-rail scaling propagates upstream and changes temperature", () => {
  const r = analyze(example, example),
    v = scenario(r, {}, 20, "M1");
  assert.ok(v.checks[0].value > r.checks[0].value);
  assert.ok(v.rails[1].temp > r.rails[1].temp);
  assert.equal(v.rails[2].peak, r.rails[2].peak);
  assert.throws(() => scenario(r, {}, -101));
  assert.throws(() => scenario(r, {}, 10, "BT1"));
});
test("unknown loads remain unknown", () => {
  const r = analyze(demo.a, demo.b.replace("280,,", ",,"));
  assert.throws(() => scenario(r, {}, 10));
  assert.equal(advice(r, initial()).options.length, 0);
});
