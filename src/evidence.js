const { revision, decision } = require("./release");
// Keep raw values for decisions. Round only the presentation percentage.
function evidence(state, report) {
  const gate = decision(state);
  const approval = gate.result
    ? state.events?.find((e) => e.type === "approve")
    : null;
  return {
    revision: revision(state),
    gate,
    approvedAt: approval?.at ?? null,
    rules: report.rules,
    checks: report.checks.map((c) => {
      const margin = c.value == null || c.max == null ? null : c.max - c.value;
      return {
        ...c,
        margin,
        percentOver:
          margin == null || c.max <= 0
            ? null
            : Number(((100 * Math.max(0, -margin)) / c.max).toFixed(2)),
      };
    }),
  };
}
module.exports = { evidence };
