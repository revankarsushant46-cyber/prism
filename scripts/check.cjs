const fs = require("node:fs");
const { summary } = require("../src/impact");
const { merge } = require("../src/rails");
const { placements } = require("../src/studio");
function check(folder) {
  const get = (file, required = false) => {
    const path = folder + "/" + file;
    return required || fs.existsSync(path)
      ? fs.readFileSync(path, "utf8")
      : null;
  };
  const raw = get("bom.csv", true),
    base = get("base.csv"),
    sheet = get("engineering.csv");
  const combined = sheet ? merge(raw, sheet) : raw;
  const net = get("board.net");
  const bom = net ? require("../src/netlist").bind(combined, net) : combined;
  const rules = JSON.parse(get("constraints.json") || "{}");
  const pos = get("board.pos");
  const report = summary({ base: base || bom, bom, rules, version: 1 });
  return {
    checks: report.checks,
    missing: report.missing || [],
    changed: base ? report.changes.map((c) => c.ref) : null,
    placementCount: pos ? placements(pos).length : null,
    passed: report.state === "Review required",
  };
}
if (require.main === module) {
  const result = check(process.argv[2] || "hardware");
  const label = result.passed ? "Passed" : "Needs attention";
  const lines = [
    "## Prism electrical checks · " + label,
    "",
    ...result.checks.map(
      (c) =>
        "- " +
        c.label +
        " · " +
        (c.value == null ? "unknown" : +c.value.toFixed(3)) +
        " / " +
        (c.max ?? "unknown") +
        " " +
        c.unit +
        " · " +
        c.status,
    ),
    ...result.missing.map((m) => "- Missing " + m),
    "",
    "Changed references · " +
      (result.changed?.join(", ") ?? "No baseline provided"),
    "",
    "Engineering checks only. Human approvals are separate.",
  ];
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  if (!result.passed) process.exitCode = 1;
}
module.exports = { check };
