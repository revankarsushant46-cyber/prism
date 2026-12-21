const { summary } = require("./impact");
const { analyze } = require("./review");
const fmt = (v) =>
  v == null
    ? "unknown"
    : v.toLocaleString("en-US", { maximumFractionDigits: 3 });
const display = (c) => fmt(c.value) + " / " + fmt(c.max) + " " + c.unit;
const revision = (s) =>
  s.revision ??
  s.events?.find((e) => ["save", "reset"].includes(e.type))?.version ??
  0;
function decision(s) {
  const deny = (reason) => ({
    result: false,
    errorMessage: "Prism · " + reason,
  });
  if (!s) return deny("Save a board in the Prism panel before release.");
  try {
    const r = summary(s);
    const failed = r.checks.filter((c) => c.status === "fail");
    if (failed.length)
      return deny(failed.map((c) => c.label + " " + display(c)).join(" · "));
    if (r.state === "Data needed")
      return deny("Complete missing engineering inputs in Prism.");
    const waiting = r.tasks.filter((t) => !t.done);
    if (waiting.length)
      return deny(
        "Reviews pending for " + waiting.map((t) => t.title).join(", ") + ".",
      );
    if (r.state !== "Approved" || s.approved !== s.bom)
      return deny("Approve the current board in Prism.");
    return { result: true };
  } catch {
    return deny("Cannot verify this board. Check its data and retry.");
  }
}
function checklist(s) {
  const locked = (reason) => ({
    revision: 0,
    ready: false,
    completed: 0,
    total: 3,
    stages: [
      {
        id: "checks",
        title: "Engineering checks",
        status: "fail",
        detail: reason,
      },
      {
        id: "reviews",
        title: "Discipline reviews",
        status: "locked",
        detail: "Save a valid board first.",
      },
      {
        id: "approval",
        title: "Final approval",
        status: "locked",
        detail: "Resolve earlier stages first.",
      },
    ],
  });
  if (!s) return locked("Save a board in the Prism panel before release.");
  try {
    const r = summary(s);
    const rev = revision(s);
    const failed = r.checks.filter((c) => c.status === "fail");
    const unknown = r.checks.filter((c) => c.status === "unknown");
    const passed = r.checks.filter((c) => c.status === "pass");

    const stage1 = failed.length
      ? {
          id: "checks",
          title: "Engineering checks",
          status: "fail",
          detail: failed.map((c) => c.label + " " + display(c)).join(" · "),
        }
      : r.state === "Data needed" || unknown.length
        ? {
            id: "checks",
            title: "Engineering checks",
            status: "pending",
            detail: unknown.length
              ? "Missing inputs: " + unknown.map((c) => c.label).join(", ")
              : "Complete missing engineering inputs in Prism.",
          }
        : {
            id: "checks",
            title: "Engineering checks",
            status: "pass",
            detail: passed.length + " / " + r.checks.length + " checks passing",
          };

    const totalReviews = r.tasks.length;
    const waiting = r.tasks.filter((t) => !t.done);
    const doneReviews = totalReviews - waiting.length;

    const stage2 =
      totalReviews === 0
        ? {
            id: "reviews",
            title: "Discipline reviews",
            status: "pass",
            detail: "No discipline reviews required",
          }
        : waiting.length === 0
          ? {
              id: "reviews",
              title: "Discipline reviews",
              status: "pass",
              detail: doneReviews + " / " + totalReviews + " reviews recorded",
            }
          : {
              id: "reviews",
              title: "Discipline reviews",
              status: "pending",
              detail:
                doneReviews +
                " / " +
                totalReviews +
                " complete · Pending: " +
                waiting.map((t) => t.title).join(", "),
            };

    const approved = r.state === "Approved" && s.approved === s.bom;
    const stage3 =
      approved && stage1.status === "pass" && stage2.status === "pass"
        ? {
            id: "approval",
            title: "Final approval",
            status: "pass",
            detail: "Approved for Design R" + rev,
          }
        : stage1.status === "pass" && stage2.status === "pass"
          ? {
              id: "approval",
              title: "Final approval",
              status: "ready",
              detail: "Ready to approve Design R" + rev,
            }
          : {
              id: "approval",
              title: "Final approval",
              status: "locked",
              detail:
                stage1.status !== "pass"
                  ? "Resolve engineering checks first"
                  : "Complete open discipline reviews first",
            };

    const stages = [stage1, stage2, stage3];
    const completed = stages.filter((st) => st.status === "pass").length;
    return {
      revision: rev,
      ready: completed === 3 && decision(s).result,
      completed,
      total: 3,
      stages,
    };
  } catch {
    return locked("Cannot verify this board. Check its data and retry.");
  }
}
function explain(s) {
  const r = analyze(s.base, s.bom, s.approved, s.rules);
  const { rules, checks } = summary(s);
  const groups = checks.map((c) => ({ ...c, lines: [] }));
  const [power, mass, thermal] = groups;
  if (r.rails) {
    for (const rail of r.rails) {
      const id = rail.ref + " · " + rail.rail;
      if (rail.peak == null) {
        power.lines.push(id + " · Peak demand unavailable");
        continue;
      }
      power.lines.push(
        id +
          " · " +
          fmt((rail.peak * rail.voltage) / 1000) +
          " W ÷ " +
          fmt(rail.voltage) +
          " V = " +
          fmt(rail.peak) +
          " mA · limit " +
          fmt(rail.limit) +
          " mA",
      );
      if (rail.role === "converter" && rail.peakInput != null)
        power.lines.push(
          rail.ref +
            " input · " +
            fmt((rail.peak * rail.voltage) / 1000) +
            " W ÷ " +
            fmt(rail.eff) +
            "% = " +
            fmt(rail.peakInput) +
            " W",
        );
    }
    for (const p of [...r.rails, ...r.switches]) {
      const source = r.rows.find((x) => x.ref === p.ref);
      if (!source.theta) continue;
      const loss = p.role === "converter" ? p.dissipation : p.loss;
      if (p.role === "converter" && p.steadyInput != null)
        thermal?.lines.push(
          p.ref +
            " steady loss · " +
            fmt(p.steadyInput) +
            " W × (1 − " +
            fmt(p.eff) +
            "%) = " +
            fmt(loss) +
            " W",
        );
      thermal?.lines.push(
        p.ref +
          " · " +
          fmt(rules.ambient) +
          " °C + " +
          fmt(loss) +
          " W × " +
          fmt(source.theta) +
          " °C/W = " +
          fmt(p.temp) +
          " °C",
      );
    }
  } else {
    for (const p of r.rows)
      if (p.ref !== "U1") power.lines.push(p.ref + " · " + fmt(p.load) + " mA");
    const u = r.rows.find((p) => p.ref === "U1");
    thermal.lines.push(
      fmt(rules.ambient) +
        " °C + " +
        fmt(u.loss) +
        " W × " +
        fmt(u.theta) +
        " °C/W = " +
        fmt(thermal.value) +
        " °C",
    );
  }
  for (const p of r.rows) mass.lines.push(p.ref + " · " + fmt(p.mass) + " g");
  for (const c of groups) {
    if (c.status === "unknown")
      c.lines.push("Inputs missing. This check cannot pass.");
    else
      c.lines.push(
        "Margin · " +
          fmt(c.max) +
          " − " +
          fmt(c.value) +
          " = " +
          fmt(c.max - c.value) +
          " " +
          c.unit,
      );
  }
  return groups;
}
function plan(s) {
  const r = summary(s);
  return r.tasks
    .filter((t) => !t.done)
    .map((t) => {
      const key = "[Prism R" + revision(s) + " " + t.id + "]";
      return {
        domain: t.id,
        revision: revision(s),
        title: key + " Verify " + t.title.toLowerCase() + " changes",
        description: [
          t.task,
          "Affected references · " + t.refs.join(", "),
          ...r.checks.map(
            (c) => c.label + " · " + display(c) + " · " + c.status,
          ),
          "Record evidence in Prism for this revision. Closing this task does not approve the board.",
        ]
          .join("\n")
          .slice(0, 3500),
      };
    });
}
module.exports = { checklist, decision, explain, plan, revision };
