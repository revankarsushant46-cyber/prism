const test = require("node:test"),
  assert = require("node:assert/strict");
const { extract } = require("../src/kicad");
const { geometry, projection, connections } = require("../src/pcb");
test("native rectangle, copper, via and rotated pad survive Y inversion", () => {
  const raw =
    '(kicad_pcb (gr_rect(start 0 0)(end 45 22)(layer "Edge.Cuts")) (segment(start 1 2)(end 8 9)(width 0.25)(layer "B.Cu"))(via(at 3 5)(size 0.7))(footprint "QFN"(at 20 10 90)(layer "F.Cu")(property "Reference" "IC8")(pad "1" smd rect(at 2 0 90)(size 1 2)(layers "F.Cu"))))';
  const g = geometry(extract(raw).pos);
  assert.deepEqual(g[0], ["rect", 0, 0, 45, -22]);
  assert.deepEqual(g[1], ["track", 1, -2, 8, -9, 0.25, 1]);
  assert.deepEqual(g[2], ["via", 3, -5, 0.7]);
  assert.deepEqual(g[3], ["pad", 20, -8, 1, 2, 90, 0, 0]);
  assert.deepEqual(geometry("#PCB [[1,null]]"), []);
});
test("projection preserves proportions and centres for arbitrary boards", () => {
  for (let i = 1; i <= 100; i++) {
    const pts = [
      { x: -i, y: 3 },
      { x: i, y: i + 3 },
    ];
    const v = projection(pts, [], 550, 420);
    assert.ok(Math.abs(v.x(i) - v.x(-i) - 2 * (v.y(3) - v.y(i + 3))) < 1e-6);
    assert.ok(v.x(-i) > 0 && v.y(i + 3) > 0);
  }
});
test("only explicit driver and consumer relationships generate guides", () => {
  const rows = [
    { ref: "X", role: "source", rail: "in" },
    { ref: "V", role: "converter", input: "in", rail: "out" },
    { ref: "L", role: "load", rail: "out" },
    { ref: "M", role: "passive" },
  ];
  assert.deepEqual(connections(rows), [
    ["X", "V", "in"],
    ["V", "L", "out"],
  ]);
});
test("unknown and malformed canvas metadata never reaches rendering", () => {
  for (const raw of [
    "#PCB [",
    '#PCB [["line",0,1,2,"3"]]',
    '#PCB [["rect",0,0,1,1e99]]',
    "Ref,X,Y",
  ])
    assert.deepEqual(geometry(raw), []);
  const v = projection(
    [{ x: 7, y: 10 }],
    [
      ["circle", 0, 0, 0, 30],
      ["arc", 1, 2, 0, 3, 8, 8],
    ],
    400,
    500,
  );
  assert.ok(v.left > 0 && v.right < 400 && v.top > 0 && v.bottom < 500);
});
test("dense KiCad copper falls back to intact placements with explicit notice", () => {
  const raw =
    '(kicad_pcb (footprint "X"(at 1 2)(layer "F.Cu")(property "Reference" "Q1"))' +
    '(segment(start 1 2)(end 8 9)(width 0.25)(layer "F.Cu"))'.repeat(6000) +
    ")";
  const { pos } = extract(raw);
  assert.match(pos, /^#GEOMETRY_LIMIT/);
  assert.equal(require("../src/studio").placements(pos)[0].ref, "Q1");
});
