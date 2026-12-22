const test = require("node:test"),
  assert = require("node:assert/strict");
const { extract } = require("../src/kicad");
const { parseExtended } = require("../src/rails");
const { placements } = require("../src/studio");
const unit =
  '(symbol (unit 1)(property "Reference" "U1")(property "Value" "Amp, dual")(property "MPN" "LM358"))';
test("schematic ignores library definitions and DNP, combines distinct units", () => {
  const r = extract(
    "(kicad_sch (lib_symbols " +
      unit +
      ") " +
      unit +
      unit.replace("unit 1", "unit 2") +
      "(symbol (dnp yes)))",
  );
  assert.equal(r.count, 1);
  assert.equal(r.excluded, 1);
  assert.equal(parseExtended(r.csv).get("U1").value, "Amp, dual");
});
test("PCB extracts footprint, side, angle and custom fields", () => {
  const r = extract(
    '(kicad_pcb (footprint "R:0603" (layer "B.Cu")(at 5 -2 90)(fp_text reference R1)(property "Mass_g" "0.1")) (footprint "Hole" (attr exclude_from_bom)))',
  );
  assert.equal(parseExtended(r.csv).get("R1").mass, 0.1);
  assert.deepEqual(placements(r.pos), [
    { ref: "R1", x: 5, y: 2, angle: 90, side: "bottom" },
  ]);
});
test("netlist reads component fields", () =>
  assert.match(
    extract(
      '(export (components (comp (ref C1)(value 10u)(fields (field (name MPN) "CAP-10")))))',
    ).csv,
    /CAP-10/,
  ));
test("reject incomplete or ambiguous designs", () => {
  for (const f of [
    "(kicad_sch " + unit + unit + ")",
    "(kicad_sch " + unit + "(sheet))",
    "(kicad_sch " + unit,
    '(kicad_sch (symbol (property "Reference" "R?")))',
    "(export)",
  ])
    assert.throws(() => extract(f));
});
