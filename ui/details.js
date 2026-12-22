import { advice, scenario } from "../src/scenarios";
import { node } from "./studio";
import { placements } from "../src/studio";
import { revision } from "../src/release";
import { auditHistory } from "../src/state";
import { analyze } from "../src/review";
import { ArrowUpRight, createElement } from "lucide";

const $ = (id) => document.getElementById(id);
const fmt = (v, u = "") =>
  v == null
    ? "—"
    : v.toLocaleString("en-US", { maximumFractionDigits: 3 }) +
      (u ? " " + u : "");
const margin = (c) =>
  c.value == null || c.max == null ? "Unknown" : fmt(c.max - c.value, c.unit);
const stamp = (t) => (t ? new Date(t).toLocaleString() : "—");
function panel(name, description, host = $("deep")) {
  const section = node("section", "", "detailPanel");
  section.append(node("h2", name));
  if (description) section.append(node("p", description));
  host.append(section);
  return section;
}
function action(host, label, fn) {
  const btn = node("button", label, "detailLink");
  btn.append(createElement(ArrowUpRight));
  btn.onclick = fn;
  host.append(btn);
}
function matrix(host, columns, rows) {
  const frame = node("div", "", "matrix"),
    table = node("table", "");
  const head = table.createTHead().insertRow(),
    body = table.createTBody();
  for (const label of columns) head.append(node("th", label));
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.append(node("td", value ?? "—"));
  }
  frame.append(table);
  host.append(frame);
}
function summary(host, items) {
  const list = node("dl", "", "summaryStrip");
  for (const [title, value] of items) {
    const block = node("div", "");
    block.append(node("dt", title), node("dd", value));
    list.append(block);
  }
  host.append(list);
}
function filter(host, history) {
  const controls = node("div", "", "findRows"),
    input = node("input", ""),
    total = node("small", "");
  input.type = "search";
  input.placeholder = history
    ? "Search events, notes or reviewers"
    : "Search reference, part, role or rail";
  input.setAttribute("aria-label", input.placeholder);
  total.setAttribute("aria-live", "polite");
  const select = node("select", "");
  select.setAttribute("aria-label", history ? "Event type" : "Part change");
  for (const option of history
    ? ["All events", "Review", "Final approval", "BOM saved", "Demo reset"]
    : ["All parts", "Added", "Modified", "Removed", "Unchanged"])
    select.add(new Option(option, option));
  function apply() {
    let shown = 0;
    for (const row of document.querySelectorAll("#table tr")) {
      if (row.querySelector("th") || row.classList.contains("header")) continue;
      const match = history
        ? row.querySelector(".auditEvent b")?.textContent
        : row.lastElementChild?.textContent;
      const text = Array.from(row.cells, (c) => c.textContent)
        .join(" ")
        .toLowerCase();
      row.hidden = !!(
        (select.selectedIndex && !match?.startsWith(select.value)) ||
        !text.includes(input.value.trim().toLowerCase())
      );
      if (!row.hidden && (!history || match)) shown++;
    }
    total.textContent = shown + " shown";
  }
  input.oninput = select.onchange = apply;
  controls.append(input, select, total);
  host.append(controls);
  apply();
}
export function details(page, state, report, r, go) {
  const deep = $("deep"),
    library = $("library"),
    methods = $("methods");
  deep.replaceChildren();
  library.replaceChildren();
  methods.replaceChildren();
  const rev = "R" + revision(state),
    rows = r.rows,
    changes = report.changes,
    tasks = report.tasks;
  const points = state.positions ? placements(state.positions) : [];
  const current = new Map(rows.map((p) => [p.ref, p]));
  const changed = new Set(r.changed);
  if (page === "overview") {
    const card = panel(
      "Revision comparison",
      "Each revision shows the calculated value against its limit. Margin applies to the candidate.",
    );
    const before = analyze(state.base, state.base, null, state.rules).checks;
    const reading = (check) =>
      check ? fmt(check.value) + " / " + fmt(check.max, check.unit) : "—";
    matrix(
      card,
      ["Check", "Baseline", "Candidate", "Remaining margin"],
      report.checks.map((c, i) => [
        c.label,
        reading(before[i]) +
          (before[i]?.label && before[i].label !== c.label
            ? " (" + before[i].label + ")"
            : ""),
        reading(c),
        margin(c),
      ]),
    );
    const foot = node("div", "", "line");
    card.append(foot);
    foot.append(
      node(
        "small",
        changes.length +
          " changed · " +
          rows.length +
          " candidate parts · Design " +
          rev,
      ),
    );
    action(foot, "Inspect parts", () => go("bom"));
  } else if (page === "power") {
    const stages = r.rails || [
      {
        ref: "U1",
        rail: "Single rail",
        steady: r.checks[0].value,
        limit: r.checks[0].max,
        dissipation: current.get("U1")?.loss,
        temp: r.checks[2].value,
      },
    ];
    const card = panel(
      "Saved rail headroom",
      r.rails
        ? "Coincident peak current is checked separately on each rail. Temperature uses steady dissipation."
        : "The single-rail BOM supplies one current profile and a fixed loss for U1.",
    );
    for (const p of stages) {
      const draw = r.rails ? p.peak : p.steady;
      const strip = node("div", "", "railBudget"),
        bar = node("div", "", "budgetTrack"),
        fill = node("div", "");
      const valid = draw != null && p.limit > 0;
      const pct = valid ? (100 * draw) / p.limit : null;
      fill.style.width = valid ? Math.min(100, pct) + "%" : "0%";
      if (valid && pct > 100) fill.className = "excess";
      bar.append(fill);
      strip.append(
        node("b", p.ref + " · " + p.rail),
        bar,
        node("strong", valid ? fmt(pct, "%") : "Incomplete"),
        node(
          "span",
          valid ? fmt(p.limit - draw, "mA") + " margin" : "Check inputs",
        ),
      );
      card.append(strip);
    }
    if (stages.length)
      matrix(
        card,
        ["Stage", "Voltage", "Demand", "Loss", "Junction"],
        stages.map((p) => [
          p.ref,
          fmt(p.voltage, "V"),
          fmt(r.rails ? p.peak : p.steady, "mA"),
          fmt(p.dissipation, "W"),
          fmt(p.temp, "°C"),
        ]),
      );
    else
      card.append(
        node(
          "p",
          "Assign source and converter roles to calculate rail margins.",
        ),
      );
    action(card, "View calculations", () => go("evidence"));
    const { items, options } = advice(r, state);
    const compare = panel(
      "Compare fixes",
      "Simulations use the saved board. Each column shows remaining capacity. Negative values exceed the limit.",
    );
    for (const item of items) compare.append(node("p", item));
    const controls = node("div", "", "findRows"),
      target = node("select", ""),
      change = node("input", ""),
      output = node("div", "");
    target.setAttribute("aria-label", "Simulation target");
    target.add(new Option("All loads", ""));
    for (const p of rows.filter((p) =>
      r.rails ? p.role === "load" : p.ref !== "U1",
    ))
      target.add(
        new Option(p.ref + " · " + (p.mpn || p.value || "Load"), p.ref),
      );
    change.type = "number";
    change.min = "-100";
    change.max = "200";
    change.step = "any";
    change.value = "20";
    change.setAttribute("aria-label", "Load change in percent");
    controls.append(target, change, node("span", "% load change"));
    output.setAttribute("aria-live", "polite");
    function refresh() {
      output.replaceChildren();
      const cases = [{ label: "Saved board", checks: r.checks }, ...options];
      try {
        const trial = scenario(
          r,
          state.rules,
          change.valueAsNumber,
          target.value,
        );
        cases.push({
          label:
            trial.target +
            " · " +
            (trial.percent > 0 ? "+" : "") +
            trial.percent +
            "%",
          checks: trial.checks,
        });
        output.append(node("p", trial.assumption));
      } catch (e) {
        output.append(node("p", e.message));
      }
      matrix(
        output,
        ["Scenario", "Current", "Mass", "Junction", "Checks"],
        cases.map(({ label, checks }) => [
          label,
          ...[0, 1, 2].map((i) =>
            checks[i]
              ? checks[i].status === "unknown"
                ? "Unknown"
                : margin(checks[i])
              : "—",
          ),
          checks.some((c) => c.status === "fail")
            ? "Over limit"
            : checks.some((c) => c.status === "unknown") || r.missing?.length
              ? "Incomplete"
              : "Within limits",
        ]),
      );
    }
    change.oninput = target.onchange = refresh;
    compare.append(controls, output);
    refresh();
    if (state.canEdit !== false && options.some((o) => o.label === "REG-900"))
      action(compare, "Review regulator swap", () => $("swap").click());
  } else if (page === "pcb") {
    const matched = points.filter((p) => current.has(p.ref)),
      located = new Set(matched.map((p) => p.ref));
    const card = panel(
      "Placement coverage",
      points.length
        ? "Coordinates are component centroids in millimetres. Confirm package clearances in your PCB editor."
        : "No placement file is attached. An illustrative drawing cannot establish physical clearances.",
    );
    summary(card, [
      ["Matched", matched.length + " / " + rows.length],
      ["Top", matched.filter((p) => p.side === "top").length],
      ["Bottom", matched.filter((p) => p.side === "bottom").length],
      ["Unmatched markers", points.length - matched.length],
    ]);
    if (points.length)
      matrix(
        card,
        ["Ref", "Part", "X / Y (mm)", "Rotation", "Side"],
        points.map((p) => [
          p.ref,
          current.get(p.ref)?.mpn || "Unmatched",
          fmt(p.x) + " / " + fmt(p.y),
          fmt(p.angle, "°"),
          p.side,
        ]),
      );
    const missing = rows.filter((p) => !located.has(p.ref));
    if (missing.length)
      card.append(
        node(
          "p",
          "Missing positions · " + missing.map((p) => p.ref).join(", "),
        ),
      );
    const mass = panel(
      "Component mass",
      "Heaviest listed parts first. Unknown masses are excluded from this ranking.",
    );
    matrix(
      mass,
      ["Reference", "Part", "Mass", "Revision"],
      rows
        .filter((p) => p.mass != null)
        .sort((a, b) => b.mass - a.mass)
        .slice(0, 8)
        .map((p) => [
          p.ref,
          p.mpn,
          fmt(p.mass, "g"),
          changed.has(p.ref) ? "Changed" : "Unchanged",
        ]),
    );
  } else if (page === "bom") {
    const a = changes.filter((c) => !c.before).length,
      d = changes.filter((c) => !c.after).length;
    summary(library, [
      ["Candidate parts", rows.length],
      ["Added", a],
      ["Modified", changes.length - a - d],
      ["Removed", d],
    ]);
    filter(library, false);
    const card = panel(
      "Part changes",
      changes.length
        ? "Changed component fields from Rev A to the candidate."
        : "All component fields match the baseline.",
    );
    const fields = {
      mpn: "Part",
      role: "Role",
      value: "Value",
      footprint: "Footprint",
      rail: "Rail",
      input: "Input",
      load: "Load (mA)",
      peak: "Peak (mA)",
      limit: "Limit (mA)",
      mass: "Mass (g)",
      loss: "Loss (W)",
      theta: "Thermal resistance (°C/W)",
      voltage: "Voltage (V)",
      high: "Maximum voltage (V)",
      eff: "Efficiency (%)",
      rds: "Resistance (mΩ)",
      peakLoss: "Peak loss (W)",
    };
    const diffs = changes.flatMap((c) =>
      Object.keys({ ...c.before, ...c.after })
        .filter((k) => k !== "ref" && c.before?.[k] !== c.after?.[k])
        .map((k) => [c.ref, fields[k] || k, c.before?.[k], c.after?.[k]]),
    );
    if (diffs.length)
      matrix(card, ["Reference", "Field", "Baseline", "Candidate"], diffs);
  } else if (page === "reviews") {
    const card = panel(
      "Discipline sign-offs",
      "Each sign-off records the reviewer, verification note and time. A Jira task alone cannot approve the design.",
    );
    for (const t of tasks) {
      const line = node("article", "", "signoff");
      const header = node("div", "", "line");
      header.append(
        node("b", t.title),
        node("strong", t.done ? "Verified" : t.blocked ? "Blocked" : "Pending"),
      );
      line.append(
        header,
        node("p", t.task),
        node("small", "Affected parts · " + t.refs.join(", ")),
      );
      if (t.done)
        line.append(
          node("blockquote", t.review.note),
          node("small", t.review.who + " · " + stamp(t.review.at)),
        );
      else if (t.blocked) action(line, "Inspect limits", () => go("evidence"));
      else
        action(line, "Inspect " + t.title.toLowerCase() + " review", () => {
          $("pick").value = "";
          $("pick").onchange();
          document.querySelector('[data-review="' + t.id + '"]')?.click();
          $("impactPanel").scrollIntoView({ block: "center" });
        });
      card.append(line);
    }
    if (!tasks.length)
      card.append(
        node("p", "No discipline reviews are required by this change."),
      );
  } else if (page === "history") {
    const audit = auditHistory(state);
    summary(library, [
      ["Design", rev],
      ["Retained events", audit.entries.length],
      [
        "Reviewers",
        new Set(
          audit.entries.filter((e) => e.kind === "review").map((e) => e.who),
        ).size,
      ],
      ["Sign-offs", audit.reviewsDone + " / " + audit.reviewsTotal],
    ]);
    filter(library, true);
    const card = panel(
      "Revision timeline",
      audit.entries.length
        ? "Retained events grouped by design revision."
        : "No saved events yet. Saving a board starts the timeline. Reviews add timestamped evidence.",
    );
    const groups = new Map();
    for (const e of audit.entries) {
      if (!groups.has(e.revision)) groups.set(e.revision, []);
      groups.get(e.revision).push(e);
    }
    for (const [id, events] of groups) {
      const item = node("details", "");
      item.append(
        node(
          "summary",
          "R" +
            id +
            " · " +
            events[0].state +
            " · " +
            events.length +
            " events",
        ),
      );
      for (const e of events)
        item.append(node("p", stamp(e.at) + " · " + e.label + " · " + e.who));
      card.append(item);
    }
    if (!audit.entries.length)
      action(card, "View current reviews", () => go("reviews"));
  } else if (page === "evidence") {
    const card = panel(
      "Calculation basis",
      "Design " + rev + " · Saved values only",
      methods,
    );
    const { ambient, maxTemp, maxMass } = report.rules;
    matrix(
      card,
      ["Check", "Method", "Assumption"],
      [
        [
          "Current",
          r.rails
            ? "Input current = output power ÷ (efficiency × input voltage)"
            : "Sum the current of U1 loads",
          r.rails
            ? "Coincident peaks at minimum supply voltage"
            : "Single current profile",
        ],
        [
          "Mass",
          "Sum of listed component masses",
          fmt(maxMass, "g") + " budget",
        ],
        [
          "Junction",
          "Ambient + steady loss × thermal resistance",
          fmt(ambient, "°C") + " ambient · " + fmt(maxTemp, "°C") + " limit",
        ],
      ],
    );
    card.append(
      node(
        "p",
        "A positive margin is spare capacity. A negative margin is an overrun. Missing inputs prevent clearance.",
      ),
    );
    if (report.missing?.length)
      card.append(
        node("p", "Unresolved inputs · " + report.missing.join(", ")),
      );
  } else if (page === "settings") {
    const card = panel(
      "Project data",
      FORGE
        ? "The board is shared on this Jira issue. Jira permissions determine who can save changes."
        : "This board is saved in this browser when storage is available. Export the review before clearing site data.",
    );
    matrix(
      card,
      ["Source", "Current configuration"],
      [
        ["Workspace", $("contextKey").textContent + " · " + rev],
        ["Edit access", state.canEdit === false ? "Read only" : "Can edit"],
        ["Baseline", r.original.length + " parts"],
        ["Candidate", rows.length + " parts"],
        [
          "Placement",
          points.length ? points.length + " markers" : "No file attached",
        ],
        ["Model", r.rails ? "Rail network" : "Single regulator"],
        [
          "Required inputs",
          report.missing?.length
            ? report.missing.join(", ")
            : report.checks.some((c) => c.status === "unknown")
              ? "Missing check data"
              : "Complete",
        ],
      ],
    );
    const exports = panel(
      "Review files",
      "Download the current engineering review or open History to export the audit log.",
    );
    const line = node("div", "", "line");
    exports.append(line);
    action(line, "Download PDF", () => $("pdf").click());
    action(line, "Export review", () => $("export").click());
    action(line, "Open audit history", () => go("history"));
  }
}
