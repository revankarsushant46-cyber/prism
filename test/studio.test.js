const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  solve,
  parseExtended,
  example,
  read,
  serialize,
} = require("../src/rails");
const { placements, remap, carry } = require("../src/studio");
const { analyze, demo } = require("../src/review");
const { update, initial } = require("../src/state");
const rows = () => [...parseExtended(example).values()];
test("peak-only changes leave heat stable while steady changes update it", () => {
  const r = rows(),
    hot = () =>
      solve(r, { ambient: 35 }).rails.find((p) => p.ref === "VR1").temp;
  const value = hot();
  assert.ok(Math.abs(value - 51.4) < 1e-7);
  r.find((p) => p.ref === "M1").peak = 800;
  assert.equal(hot(), value);
  r.find((p) => p.ref === "M1").load = 400;
  assert.ok(hot() > value);
});
test("switch losses depend on through current and resistance", () => {
  const r = read(example);
  Object.assign(r.get("SW1"), {
    loss: "",
    peakLoss: "",
    rds: "100",
    theta: "60",
  });
  const s = analyze(demo.a, serialize(r)).switches[0];
  assert.ok(Math.abs(s.loss - 0.009) < 1e-8);
  assert.ok(Math.abs(s.peakLoss - 0.025) < 1e-8);
  assert.ok(Math.abs(s.temp - 25.54) < 1e-8);
});
test("EDA mapping handles arbitrary headers and grouped refs", () => {
  const csv = remap('Locations;Stock;Count\n"R1,R2";abc;2', [
    "ref",
    "mpn",
    "qty",
  ]);
  assert.equal(read(csv).get("R2").mpn, "abc");
  assert.throws(() => remap("Foo,Bar\nR1,1", ["ref", "ref"]));
});
test("placement sides, units, orientation and duplicates", () => {
  const data =
    "# Units = inches\n# Ref Val Package PosX PosY Rot Side\nR1 10k 0603 1 -2 90 bottom";
  assert.equal(placements(data)[0].x, 25.4);
  assert.equal(placements(data)[0].side, "bottom");
  assert.throws(() => placements(data + "\nR1 12k 0603 1 1 0 top"));
  assert.equal(
    placements("Designator,Mid X,Mid Y,Rotation,Layer\nU2,2mm,5mm,180,T")[0].y,
    5,
  );
});
test("changing part retains design intent but clears device ratings", () => {
  const r = read(carry("Reference,MPN\nVR1,NEW\nM1,ACTUATOR", example));
  assert.equal(r.get("VR1").input, "BAT");
  assert.equal(r.get("VR1").eff, "");
  assert.equal(r.get("M1").load, "300");
});
test("project rules survive a revision and gate sign-off", () => {
  const rules = { ambient: 45, maxTemp: 50, maxMass: 50 };
  const s = update(
    initial(),
    { type: "save", csv: example, version: 0, rules },
    "me",
  );
  const next = update(
    s,
    { type: "save", csv: example.replace("1300", "2500"), version: 1 },
    "me",
  );
  assert.equal(next.events[0].state, "Blocked");
  assert.deepEqual(next.rules, rules);
});
test("CI uses project limits, placement count and BOM diff", () => {
  const report = require("../scripts/check.cjs").check("examples/ci");
  assert.deepEqual(report.changed, ["BT1"]);
  assert.equal(report.placementCount, 7);
  assert.equal(report.passed, true);
});
test("resistance plus measured loss fails closed", () => {
  const r = read(example);
  r.get("SW1").rds = "100";
  assert.throws(() => analyze(demo.a, serialize(r)));
});
test("invalid constraints cannot override thermal sign-off", () =>
  assert.throws(() => solve(rows(), { ambient: 130, maxTemp: 110 })));
test("netlist matches unambiguous supply pins only", () => {
  const { bind } = require("../src/netlist");
  const result = bind(
    "Reference,MPN,Role\nU2,BUCK,converter\nU3,CPU,load",
    '(export (nets (net (name "BAT") (node (ref U2)(pinfunction VIN))) (net (name "3V3")(node (ref U2)(pinfunction VOUT))(node (ref U3)(pinfunction VDD)))))',
  );
  const parsed = read(result);
  assert.equal(parsed.get("U2").input, "BAT");
  assert.equal(parsed.get("U3").rail, "3V3");
});
test("Mouser response must match the exact manufacturer part", () => {
  const { extract } = require("../scripts/mouser.cjs");
  assert.equal(
    extract("X", [{ ManufacturerPartNumber: "XA" }]).status,
    "unresolved",
  );
  assert.equal(
    extract("X", [{ ManufacturerPartNumber: "X", LifecycleStatus: "Obsolete" }])
      .lifecycle,
    "Obsolete",
  );
});
test("series components are reported in watts on the correct rail", () => {
  const report = analyze(demo.a, example);
  assert.equal(report.switches[0].role, "series");
  assert.equal(report.switches[0].rail, "HV");
  assert.equal(report.switches[0].peakLoss, 0.15);
});
test("new revision with malformed placement cannot replace a board", () => {
  assert.throws(() =>
    update(
      initial(),
      { type: "save", csv: example, positions: "bad", version: 0 },
      "me",
    ),
  );
});
