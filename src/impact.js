const { analyze } = require("./review");
const rules = [
  [
    "power",
    "Electrical",
    [
      "mpn",
      "value",
      "role",
      "rail",
      "input",
      "voltage",
      "high",
      "limit",
      "load",
      "peak",
      "eff",
      "loss",
      "rds",
      "peakLoss",
    ],
    "Check peak current and regulator headroom under simultaneous loads.",
    0,
  ],
  [
    "thermal",
    "Thermal",
    [
      "mpn",
      "value",
      "role",
      "rail",
      "input",
      "voltage",
      "loss",
      "rds",
      "theta",
      "load",
      "eff",
    ],
    "Verify power loss, ambient conditions and the junction estimate.",
    2,
  ],
  [
    "mechanical",
    "Mechanical",
    ["mpn", "mass", "footprint"],
    "Check package fit, clearances and component mass against the enclosure.",
    1,
  ],
  [
    "firmware",
    "Firmware",
    ["mpn"],
    "Confirm pin mapping, drivers and startup behavior for changed ICs.",
    null,
  ],
];
function impact(state) {
  const r = analyze(state.base, state.bom, null, state.rules);
  const old = new Map(r.original.map((p) => [p.ref, p]));
  const now = new Map(r.rows.map((p) => [p.ref, p]));
  return rules.flatMap(([id, title, fields, task, index]) => {
    if (!r.rails && id === "power") fields = ["mpn", "limit", "load"];
    const relevant = (ref) =>
      id !== "firmware" || (/^U\d+$/.test(ref) && ref !== "U1");
    const refs = r.changed.filter(
      (ref) =>
        relevant(ref) &&
        fields.some((k) => old.get(ref)?.[k] !== now.get(ref)?.[k]),
    );
    if (!refs.length) return [];
    const limits = require("./rails").constraints(state.rules);
    const signature =
      JSON.stringify(
        id === "thermal"
          ? [limits.ambient, limits.maxTemp]
          : id === "mechanical"
            ? limits.maxMass
            : null,
      ) +
      JSON.stringify(
        [...now.keys()]
          .filter(relevant)
          .sort()
          .map((ref) => [ref, ...fields.map((k) => now.get(ref)[k])]),
      );
    const check = r.checks[index];
    const blocked = !!check && check.status !== "pass";
    const review = state.reviews?.[id];
    return [
      {
        id,
        title,
        refs,
        task,
        signature,
        blocked,
        done: !!review && !blocked,
        review,
        check,
      },
    ];
  });
}
function summary(state) {
  const r = analyze(state.base, state.bom, state.approved, state.rules);
  const tasks = impact(state).map(({ signature, ...item }) => item);
  const a = new Map(r.original.map((p) => [p.ref, p])),
    b = new Map(r.rows.map((p) => [p.ref, p]));
  return {
    version: state.version,
    rules: require("./rails").constraints(state.rules),
    switches: r.switches,
    state:
      r.state === "Approved" && tasks.some((t) => !t.done)
        ? "Review required"
        : r.state,
    changes: r.changed.map((ref) => ({
      ref,
      before: a.get(ref) || null,
      after: b.get(ref) || null,
    })),
    checks: r.checks,
    rails: r.rails,
    missing: r.missing,
    tasks,
  };
}
module.exports = { impact, summary };
