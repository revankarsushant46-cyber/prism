const { scenario, advice } = require("./scenarios");
const { analyze } = require("./review");
const { names } = require("./rails");
function brief(record, report, payload) {
  const r = analyze(record.base, record.bom, record.approved, record.rules);
  const delta = String(payload.loadChangePct ?? "").trim(),
    ref = String(payload.loadRef ?? "")
      .trim()
      .toUpperCase();
  let simulation;
  if (delta || ref) {
    try {
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(delta))
        throw Error("Supply a numeric load change in percent.");
      simulation = scenario(r, record.rules, Number(delta), ref);
    } catch (e) {
      simulation = { error: e.message };
    }
  }
  const rails = (
    r.rails || [{ ref: "U1", peak: r.checks[0].value, limit: r.checks[0].max }]
  )
    .filter((p) => p.limit && p.peak != null)
    .map((p) => ({
      ref: p.ref,
      margin_mA: p.limit - p.peak,
      utilizationPct: (100 * p.peak) / p.limit,
    }));
  const changes = report.changes.flatMap((c) =>
    Object.keys({ ...c.before, ...c.after })
      .filter((k) => k !== "ref" && c.before?.[k] !== c.after?.[k])
      .map((k) => ({
        ref: c.ref,
        field: names[k] || k,
        from: c.before?.[k] ?? null,
        to: c.after?.[k] ?? null,
      })),
  );
  return {
    simulation,
    lowestCurrentMargin:
      rails.sort((a, b) => a.margin_mA - b.margin_mA)[0] ?? null,
    fieldChanges: changes.slice(0, 35),
    omittedChanges: Math.max(0, changes.length - 35),
    recommendations: advice(r, record),
    nextAction:
      report.state === "Blocked"
        ? "Resolve failing checks and save a new candidate."
        : report.state === "Data needed"
          ? "Supply missing fields."
          : report.tasks.some((t) => !t.done)
            ? "Record remaining discipline reviews."
            : report.state === "Approved"
              ? "Confirm the Jira workflow configuration."
              : "Request final human approval.",
  };
}
module.exports = { brief };
