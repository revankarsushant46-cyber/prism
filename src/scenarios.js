const { analyze, demo } = require("./review");
const { solve } = require("./rails");
function scenario(r, rules, percent, ref) {
  if (!Number.isFinite(percent) || percent < -100 || percent > 200)
    throw Error("Use a load change from -100 to +200 percent.");
  const selected = r.rows.filter(
    (p) =>
      (r.rails ? p.role === "load" : p.ref !== "U1") && (!ref || p.ref === ref),
  );
  if (!selected.length) throw Error("Select an existing load reference.");
  if (selected.some((p) => p.load == null || (r.rails && p.peak == null)))
    throw Error("Complete the selected load profile first.");
  const scale = (v) => (v * (100 + percent)) / 100;
  const rows = r.rows.map((p) =>
    !selected.includes(p)
      ? p
      : r.rails
        ? { ...p, load: scale(p.load), peak: scale(p.peak) }
        : { ...p, load: Math.round(scale(p.load)) },
  );
  let checks, rails;
  if (r.rails) ({ checks, rails } = solve(rows, rules));
  else {
    checks = r.checks.map((c) => ({ ...c }));
    const c = checks[0];
    if (c.value != null) {
      c.value = rows.reduce((s, p) => s + p.load, 0);
      if (!Number.isSafeInteger(c.value))
        throw Error("Simulation exceeds current range.");
      c.status = c.value > c.max ? "fail" : "pass";
    }
  }
  return {
    simulation: true,
    percent,
    target: ref || "All loads",
    checks,
    rails: rails?.map(({ ref, peak, steady, limit, temp }) => ({
      ref,
      peak,
      steady,
      limit,
      temp,
    })),
    assumption: r.rails
      ? "Scale steady and coincident peak together. Fixed losses and efficiency held constant."
      : "Nearest whole mA per load. U1 loss and temperature held constant.",
  };
}
function advice(r, state) {
  const items = [],
    options = [],
    [power, mass, heat] = r.checks;
  if (r.missing?.length || r.checks.some((c) => c.status === "unknown"))
    items.push("Complete missing inputs before relying on the comparison.");
  if (power.status === "fail") {
    const stages = r.rails || [
      { ref: "U1", peak: power.value, limit: power.max },
    ];
    for (const p of stages)
      if (p.limit && p.peak > p.limit)
        items.push(
          p.ref +
            " needs at least " +
            Math.ceil(p.peak) +
            " mA at peak demand. Verify derating and upstream capacity.",
        );
    if (state.bom === demo.b)
      for (const [label, csv] of [
        ["REG-900", demo.fix],
        ["REG-1000", demo.a],
      ])
        options.push({
          label,
          checks: analyze(state.base, csv, null, state.rules).checks,
        });
    if (!r.missing?.length && !r.checks.some((c) => c.status === "unknown")) {
      // Find the smallest uniform reduction in tenths of a percent using the actual rail solver.
      const at = (n) => scenario(r, state.rules, -n / 10);
      let lo = 1,
        hi = 1000;
      if (at(hi).checks[0].status === "pass") {
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (at(mid).checks[0].status === "pass") hi = mid;
          else lo = mid + 1;
        }
        options.push({
          label: "Reduce all loads " + lo / 10 + "%",
          checks: at(lo).checks,
        });
      }
    }
  }
  if (mass.status === "fail")
    items.push(
      "Remove at least " +
        Math.ceil((mass.value - mass.max) * 100) / 100 +
        " g. Start with the heaviest parts in PCB.",
    );
  if (heat?.status === "fail")
    items.push(
      "Reduce steady losses or thermal resistance. Verify cooling at the design ambient.",
    );
  return { items, options };
}
module.exports = { scenario, advice };
