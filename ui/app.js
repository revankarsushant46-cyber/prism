import { choosePdb, exampleLabel } from "./pdb";
import { evidence } from "../src/evidence";
import { startPanel } from "./start.mjs";
import { releasePanel } from "./release";
import { editor, mapBoard } from "./studio";
import { showRails, importer } from "./rails";
import { impactView } from "./impact";
import { summary } from "../src/impact";
import { tree, bindTree } from "./tree";
import {
  createIcons,
  LayoutDashboard,
  Cpu,
  CircuitBoard,
  GitPullRequest,
  Layers,
  Check,
  History,
  Box,
  Settings,
  Plus,
  PanelsTopLeft,
  Zap,
  Weight,
  Thermometer,
  createElement,
  ShieldAlert,
  ZoomIn,
  Download,
  Upload,
  ArrowLeftRight,
  RotateCcw,
} from "lucide";
import { board } from "./board";
import { initial, update } from "../src/state";
import { demo, analyze } from "../src/review";
const $ = (id) => document.getElementById(id),
  modal = document.querySelector("dialog");
const storage = "prism-board-v1";
let baseline = false;
let state,
  historyTab = false,
  submit,
  issue;
const text = (id, t) => ($(id).textContent = t);
const showError = (e) => text(modal.open ? "error" : "message", e.message);
const format = (n) =>
  n == null ? "—" : Number(n.toFixed(2)).toLocaleString("en-US");
async function transact(op) {
  if (op) {
    if (state.canEdit === false)
      throw Error("Edit Issues permission required.");
    op.version = state.version;
    baseline = false;
  }
  if (FORGE) {
    const { invoke, view } = await import("@forge/bridge");
    const ctx = await view.getContext();
    if (issue && ctx.extension.issue.key !== issue)
      throw Error("Issue changed. Reload this panel.");
    state = await invoke("board", op || { type: "read" });
  } else {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(storage));
    } catch {}
    const before = saved || state || initial();
    state = op ? update(before, op, "Local reviewer") : before;
    if (op)
      try {
        localStorage.setItem(storage, JSON.stringify(state));
      } catch {
        text("message", "Storage unavailable. This review is temporary.");
      }
  }
  render();
  if (op && ["save", "reset"].includes(op.type)) go("layout-dashboard");
}
function render() {
  const r = analyze(state.base, state.bom, state.approved, state.rules);
  const imported = ![demo.a, demo.b, demo.fix].some(
    (csv) => analyze(csv, state.bom).changed.length === 0,
  );
  text("mode", FORGE ? "Jira issue panel" : "Local workspace");
  text(
    "issue",
    (issue || "HW-1") + "  /  " + (imported ? "IMPORTED BOM" : "DEMO BOARD"),
  );
  const report = summary(state);
  const snapshot = evidence(state, report);
  const example = exampleLabel(state);
  text(
    "boardTitle",
    example ||
      (imported ? "Board engineering review" : "Power distribution board"),
  );
  if (example) text("issue", (issue || "Local") + " / ILLUSTRATIVE EXAMPLE");
  text("projectName", $("boardTitle").textContent);
  text("contextKey", issue || "HW-1");
  const facts = $("releaseFacts");
  facts.replaceChildren(
    ...snapshot.checks.map((c) => {
      const el = document.createElement("div"),
        value = document.createElement("strong"),
        title = document.createElement("span"),
        detail = document.createElement("small");
      el.className = "fact " + c.status;
      title.textContent = c.label;

      detail.textContent =
        (c.margin == null
          ? "Missing input"
          : (c.margin >= 0 ? "+" : "") +
            format(c.margin) +
            " " +
            c.unit +
            " margin") +
        (c.unit === "°C"
          ? " · " + format(report.rules.ambient) + " °C ambient"
          : "");
      title.prepend(
        createElement(
          c.unit === "g" ? Weight : c.unit === "°C" ? Thermometer : Zap,
        ),
      );
      const meter = document.createElement("meter");
      meter.max = Math.max(1, c.max || 0, c.value || 0);
      meter.value = Math.max(0, c.value || 0);
      meter.hidden = c.value == null || c.max == null;
      meter.setAttribute("aria-label", c.label);
      const limit = document.createElement("em");
      limit.textContent = " / " + format(c.max) + " " + c.unit;
      value.replaceChildren(format(c.value), limit);
      el.append(title, value, meter, detail);
      return el;
    }),
  );
  r.state = report.state;
  const open = report.tasks.filter((t) => !t.done);
  text("pending", open.length);
  $("readOnly").hidden = state.canEdit !== false;
  impactView(report, openForm, {
    snapshot,
    issue,
    example,
    events: state.events || [],
  });
  releasePanel(state, report, issue);
  text("state", r.state);
  showRails(r, state);
  mapBoard(state, r);
  $("editor").onclick = () => editor(state, openForm);
  if (!r.rails) tree(r, state.version);
  $("state").className =
    r.state === "Blocked" ? "bad" : r.state === "Approved" ? "good" : "";
  $("drawing").innerHTML = board(baseline ? [] : r.changed).replace(
    "REV B",
    baseline ? "REV A" : "REV B",
  );
  $("olda").setAttribute("aria-pressed", String(baseline));
  $("newb").setAttribute("aria-pressed", String(!baseline));
  document.querySelector("aside").dataset.status = r.state;
  text(
    "passed",
    r.checks.filter((c) => c.status === "pass").length +
      " of " +
      r.checks.length +
      " passed",
  );

  text(
    "diff",
    r.changed.length +
      " component" +
      (r.changed.length === 1 ? "" : "s") +
      " changed",
  );
  text(
    "delta",
    imported
      ? "Illustration only · Demo Rev A baseline"
      : "U1  ·  REG-1000  →  " + r.rows.find((p) => p.ref === "U1").mpn,
  );
  $("checks").innerHTML = r.checks
    .map(
      (c) =>
        '<div class="metric ' +
        c.status +
        '"><div class="line"><span>' +
        c.label +
        "</span><b>" +
        format(c.value) +
        " / " +
        format(c.max) +
        " " +
        c.unit +
        '</b></div><div class="track"><div style="width:' +
        Math.min(100, (c.value / (c.max || 1)) * 100) +
        '%"></div></div></div>',
    )
    .join("");
  const [power] = r.checks;
  text(
    "margin",
    power.value == null
      ? "Current margin unavailable"
      : "Current margin   " +
          (power.max > power.value ? "+" : "") +
          format(power.max - power.value) +
          " mA",
  );

  text(
    "why",
    power.status === "fail"
      ? (r.rails ? power.label : "U1") +
          " exceeds the limit by " +
          format(power.value - power.max) +
          " mA."
      : {
          Blocked: "Resolve the highlighted limits before approval.",
          "Review required":
            "All checks pass. Final revision approval is pending.",
          Approved: "This revision has been approved.",
          "Data needed": "Complete missing part, load, mass or thermal data.",
        }[r.state],
  );
  if (!imported && power.status === "fail")
    text(
      "why",
      "U1 capacity fell from 1,000 to 700 mA. Demand stayed at 800 mA, leaving a 100 mA overload.",
    );
  if (r.rails && r.state === "Data needed")
    text("why", "Complete the missing inputs in the engineering CSV.");
  const action = $("action");
  const needs = r.state === "Review required" && open.length > 0;
  if (needs)
    text(
      "why",
      "Engineering limits pass. Complete the remaining reviews to approve this revision.",
    );
  text(
    "action",
    r.state === "Approved"
      ? "Revision approved"
      : r.state === "Review required"
        ? "Approve revision"
        : power.status === "fail" && !imported
          ? "Try 900 mA regulator →"
          : "Edit BOM",
  );
  if (needs) text("action", "Review changes ↓");
  action.disabled = r.state === "Approved";
  action.onclick = () =>
    needs
      ? (() => {
          $("pick").value = "";
          $("pick").onchange();
          $("impactPanel").scrollIntoView({ block: "center" });
          $("verify").focus({ preventScroll: true });
        })()
      : r.state === "Review required"
        ? confirmOp(
            "approve",
            "Approve revision?",
            "Approve this exact saved revision after reviewing the evidence.",
          )
        : power.status === "fail" && !imported
          ? swap()
          : edit();
  for (const id of ["parts", "history"])
    $(id).setAttribute(
      "aria-pressed",
      String((id === "history") === historyTab),
    );
  document.querySelector(".filter").hidden = historyTab;
  const table = document.createElement("table");
  function row(values, header = false, changed = false) {
    const tr = table.insertRow();
    if (changed) tr.className = "changed";
    for (const value of values) {
      const cell = document.createElement(header ? "th" : "td");
      cell.textContent = value ?? "—";
      if (!header && !historyTab && cell.cellIndex === values.length - 1)
        cell.className = "change";
      tr.append(cell);
    }
  }
  if (historyTab) {
    row(["Revision event", "Reviewer", "Result", "Time"], true);
    for (const ev of state.events)
      row([
        "#" + ev.version + " · " + ev.type,
        ev.who,
        ev.state,
        new Date(ev.at).toLocaleString(),
      ]);
    if (!state.events.length) row(["No reviews yet", "—", "—", "—"]);
  } else {
    row(
      [
        "Ref",
        "Rev A part",
        "Candidate part",
        ...(r.rails
          ? ["Role", "Rail", "Steady (mA)", "Peak (mA)"]
          : ["Load (mA)"]),
        "Limit (mA)",
        "Mass (g)",
        "Change",
      ],
      true,
    );
    const a = new Map(r.original.map((p) => [p.ref, p])),
      b = new Map(r.rows.map((p) => [p.ref, p]));
    for (const ref of new Set([...a.keys(), ...b.keys()])) {
      const p = b.get(ref),
        changed = r.changed.includes(ref);
      if ($("changed").checked && !changed) continue;
      row(
        [
          ref,
          a.get(ref)?.mpn,
          p?.mpn,
          ...(r.rails ? [p?.role, p?.rail, p?.load, p?.peak] : [p?.load]),
          p?.limit,
          p?.mass,
          !p
            ? "Removed"
            : !a.has(ref)
              ? "Added"
              : changed
                ? "Modified"
                : "Unchanged",
        ],
        false,
        changed,
      );
    }
  }
  $("table").replaceChildren(table);
  for (const id of [
    "dual",
    "newBoard",
    "battery",
    "import",
    "reset",
    "swap",
    "seed",
    "editor",
    "verify",
  ])
    $(id).disabled = state.canEdit === false;
  if (state.canEdit === false && !needs) action.disabled = true;
}
function openForm(title, html, label, fn) {
  text("dialogTitle", title);
  text("error", "");
  $("fields").innerHTML = html;
  text("submit", label);
  submit = fn;
  modal.showModal();
}
function edit() {
  importer(state, openForm);
}
$("dual").onclick = () => choosePdb(openForm);
$("newBoard").onclick = () => editor(state, openForm, true);
$("battery").onclick = () => importer(state, openForm, true);
function swap() {
  openForm(
    "Swap U1",
    '<p>Replace the regulator in the current BOM. Demo values are illustrative.</p><div id="previewSwap"></div><label>Regulator<select id="choice"><option value="fix">REG-900 · 900 mA · 12 g · 1.2 W · 40 °C/W</option><option value="b">REG-700 · 700 mA · 10 g · 1.8 W · 44 °C/W</option><option value="a">REG-1000 · 1000 mA · 12 g · 1 W · 40 °C/W</option></select></label>',
    "Apply swap",
    () => {
      const parts = analyze(state.base, state.bom).rows;
      const reg = demo[$("choice").value].split("\n")[1];
      const rows = parts.map((p) =>
        p.ref === "U1"
          ? reg
          : [
              p.ref,
              '"' + p.mpn.replaceAll('"', '""') + '"',
              p.load,
              "",
              p.mass,
              "",
              "",
            ].join(","),
      );
      return { type: "save", csv: [demo.a.split("\n")[0], ...rows].join("\n") };
    },
  );
  function preview() {
    const before = analyze(state.base, state.bom, null, state.rules);
    const after = analyze(state.base, submit().csv, null, state.rules);
    $("previewSwap").replaceChildren();
    for (const [i, c] of after.checks.entries()) {
      const row = document.createElement("p");
      const value = (t) =>
        i === 0 ? (t.value === null ? null : t.max - t.value) : t.value;
      row.textContent =
        (i === 0 ? "Current margin" : c.label) +
        "   " +
        format(value(before.checks[i])) +
        " → " +
        format(value(c)) +
        " " +
        c.unit;
      $("previewSwap").append(row);
    }
    const status = document.createElement("b");
    status.textContent = "After swap · " + after.state;
    $("previewSwap").append(status);
  }
  $("choice").onchange = preview;
  preview();
}
function confirmOp(type, title, msg) {
  openForm(
    title,
    "<p>" + msg + "</p>",
    type === "approve" ? "Confirm approval" : "Reset demo",
    () => ({ type, csv: state.bom }),
  );
}
$("form").onsubmit = async (e) => {
  e.preventDefault();
  $("submit").disabled = true;
  try {
    await transact(submit());
    modal.close();
  } catch (err) {
    showError(err);
  } finally {
    $("submit").disabled = false;
  }
};
if (FORGE)
  $("seed").onclick = () =>
    transact({ type: "save", csv: demo.b }).catch(showError);
$("close").onclick = () => modal.close();
$("swap").onclick = swap;
$("import").onclick = edit;
$("reset").onclick = () =>
  confirmOp(
    "reset",
    "Reset demo?",
    "Replace the current BOM with the overloaded sample. Review history will be kept.",
  );
$("history").onclick = () => {
  historyTab = true;
  render();
};
$("parts").onclick = () => {
  historyTab = false;
  render();
};

$("olda").onclick = () => {
  baseline = true;
  render();
};
$("newb").onclick = () => {
  baseline = false;
  render();
};
$("zoom").onclick = () => {
  $("drawing").classList.toggle("zoomed");
  $("zoom").setAttribute(
    "aria-pressed",
    String($("drawing").classList.contains("zoomed")),
  );
};
$("changed").onchange = render;
if (!FORGE && location.protocol.startsWith("http")) {
  const pristine = "<!doctype html>" + document.documentElement.outerHTML;
  $("offline").hidden = false;
  $("offline").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([pristine], { type: "text/html" }));
    a.download = "Prism.html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
}
createIcons({
  icons: {
    LayoutDashboard,
    Cpu,
    CircuitBoard,
    GitPullRequest,
    Layers,
    Check,
    History,
    Box,
    Settings,
    Plus,
    PanelsTopLeft,
    ShieldAlert,
    ZoomIn,
    Download,
    Upload,
    ArrowLeftRight,
    RotateCcw,
  },
});
bindTree();
const sidebar = document.querySelector(".sidebar nav");
const routes = {
  "layout-dashboard": () => document.querySelector(".top"),
  "git-pull-request": () =>
    $("network").hidden ? document.querySelector(".power") : $("network"),
  "circuit-board": () =>
    $("layout").hidden ? document.querySelector(".grid") : $("layout"),
  layers: () => document.querySelector(".list"),
  check: () => $("releaseBar"),
  history: () => document.querySelector(".list"),
  box: () => $("gate"),
  settings: () => $("settings"),
};
function active(key) {
  for (const button of sidebar.querySelectorAll("button")) {
    if (button.dataset.view === key)
      button.setAttribute("aria-current", "location");
    else button.removeAttribute("aria-current");
  }
}
function go(key) {
  if (key === "box") {
    $("gate").click();
    return;
  }
  if (key === "layers" || key === "history")
    $(key === "layers" ? "parts" : "history").click();
  const target = routes[key]();
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
  active(key);
}
sidebar.onclick = (event) => {
  const button = event.target.closest("button");
  if (button) go(button.dataset.view);
};
$("examples").onclick = $("project").onclick = () => go("settings");
$("history").addEventListener("click", () => active("history"));
$("parts").addEventListener("click", () => active("layers"));
active("layout-dashboard");
const compact = matchMedia("(max-width:735px)");
const workspace = document.querySelector(".workspace");
function placeWorkspace() {
  (compact.matches ? $("settings") : document.querySelector(".sidebar")).append(
    workspace,
  );
}
placeWorkspace();
compact.addEventListener("change", placeWorkspace);
if (FORGE)
  startPanel((key, data) => {
    issue = key;
    state = data;
    render();
  });
else transact().catch(showError);
