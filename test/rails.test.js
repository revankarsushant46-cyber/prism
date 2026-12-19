const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { analyze, demo } = require("../src/review");
const { example, merge, parseExtended } = require("../src/rails");
const run = (csv = example) => analyze(demo.a, csv);
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + " vs " + y);
test("parallel 12 and 3.3 V loads propagate watts to battery", () => {
  const r = run(),
    bat = r.rails.find((p) => p.rail === "BAT");
  close(bat.steady, (((3.6 + 0.09) / 0.9 + 0.99 / 0.9) * 1000) / 6);
  close(bat.peak, (((6 + 0.15) / 0.9 + 1.65 / 0.9) * 1000) / 6);
  close(bat.highPeak, (bat.peak * 6) / 8.4);
  assert.equal(r.checks[0].status, "fail");
  assert.equal(r.checks[1].value, 56);
});
test("thermal dissipation uses steady current alone", () => {
  const boost = (csv) => run(csv).rails.find((p) => p.rail === "HV");
  close(boost(example).temp, 25 + (3.69 / 0.9 - 3.69) * 40);
  close(boost(example).temp, boost(example.replaceAll("500", "900")).temp);
});
test("cascaded conversion counts downstream input once", () => {
  const child = run(example.replace("LV,BAT", "LV,HV")).rails.find(
    (p) => p.rail === "HV",
  );
  close(child.steady, 300 + 90 / 12 + 1100 / 12);
});
test("missing peak cannot produce clearance", () => {
  const r = run(example.replaceAll("300,500", "300,").replace("1300", "3000"));
  assert.equal(r.state, "Data needed");
  assert.equal(r.rails.find((p) => p.rail === "BAT").peak, null);
});
test("unknown efficiency never defaults to 100 percent", () => {
  const r = run(example.replace("90,40", ",40"));
  assert.equal(r.rails.find((p) => p.rail === "BAT").steady, null);
});
for (const [from, to] of [
  ["LV,BAT", "LV,LV"],
  ["LV,BAT", "HV,BAT"],
  ["LV,BAT", "LV,NOPE"],
  ["300,500", "300,200"],
  ["90,40", "101,40"],
  ["6,8.4", "6,5"],
])
  test("invalid " + to, () =>
    assert.throws(() => run(example.replace(from, to))),
  );
const eda =
  'Designator,Manufacturer Part Number,Value,Footprint,Quantity\n"R1, R2",RC,10k,0603,2';
test("EDA grouped references expand, unresolved fields block approval", () => {
  const r = run(eda);
  assert.equal(r.rows.length, 2);
  assert.equal(r.state, "Data needed");
});
test("qty mismatch rejected", () =>
  assert.throws(() => run(eda.replace("0603,2", "0603,3"))));
test("reusable engineering sheet joins exact references and preserves identity", () => {
  const fields = "Reference,Role,Mass_g\nR1,passive,0.2\nR2,passive,0.2";
  const r = run(merge(eda, fields));
  close(r.checks[1].value, 0.4);
  assert.equal(r.rows[1].footprint, "0603");
  assert.throws(() => merge(eda, fields.replace("R1", "R9")));
});
const { serialize, read } = require("../src/rails");
const { initial, update } = require("../src/state");
test("normalized engineering CSV round trip", () => {
  assert.deepEqual(run(serialize(read(example))).rails, run().rails);
});
test("series peak loss cannot be inferred from steady loss", () => {
  const r = run(example.replace("0.09,0.15", "0.09,"));
  assert.equal(r.state, "Data needed");
  assert.equal(r.rails[0].peak, null);
});
test("new design cannot silently inherit fields from another MPN", () => {
  assert.throws(() => merge(eda, "Reference,MPN,Mass_g\nR1,DIFFERENT,5"));
});
test("standalone source with fractional loads and mass-only passive", () => {
  const csv =
    "Reference,Value,Role,Rail,Voltage_V,Limit_mA,Steady_mA,Peak_mA,Mass_g\nJ1,5V,source,A,5,10,,,2\nD1,LED,load,A,,,0.25,10,1\nL1,coil,passive,,,,,,3";
  const r = run(csv);
  assert.equal(r.state, "Review required");
  assert.equal(r.rails[0].peak, 10);
  assert.equal(r.checks[1].value, 6);
});
test("higher peak invalidates prior power sign-off but keeps steady thermal verification", () => {
  const base = example.replace("1300", "2500");
  const csv = base.replace("300,500", "310,500");
  let s = update(initial(), { type: "save", base, csv, version: 0 }, "case");
  for (const domain of ["power", "thermal"])
    s = update(
      s,
      { type: "review", domain, note: "bench verified", version: s.version },
      "case",
    );
  s = update(
    s,
    {
      type: "save",
      csv: csv.replace("310,500", "310,550"),
      version: s.version,
    },
    "case",
  );
  assert.deepEqual(Object.keys(s.reviews), ["thermal"]);
});
test("duplicate driver and graph loop are rejected even when disconnected", () => {
  assert.throws(
    () => run(example.replace("HV,BAT", "HV,LV").replace("LV,BAT", "LV,HV")),
    /Cycle/,
  );
});
test("unassigned parts prevent misleading whole-board rollups", () => {
  const r = run(example.replace("passive", ""));
  assert.equal(r.state, "Data needed");
  assert.equal(r.rails[0].steady, null);
});
