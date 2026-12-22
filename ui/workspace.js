import { details } from "./details";
import { explain } from "../src/release";
import { node } from "./studio";
import { createElement, Zap, Thermometer, Weight, Cpu } from "lucide";
const $ = (id) => document.getElementById(id);
const views = {
  overview: ["Overview", ""],
  power: [
    "Power distribution",
    "Select a load or rail to inspect its contribution. Simulations leave saved checks unchanged.",
  ],
  pcb: [
    "PCB inspection",
    "Inspect the board layout and compare component changes against the baseline.",
  ],
  bom: [
    "Bill of materials",
    "Compare candidate parts with Rev A. Filter the table to isolate changed references.",
  ],
  reviews: [
    "Release reviews",
    "Resolve failed checks, record discipline sign-offs and approve the saved revision.",
  ],
  history: [
    "Approval history",
    "Trace reviewer notes, recorded checks and superseded approvals by revision.",
  ],
  evidence: [
    "Engineering evidence",
    "Inspect the calculations behind each saved limit. Simulated loads are excluded.",
  ],
  settings: [
    "Project settings",
    "Manage this workspace, example designs and calculation limits.",
  ],
};
const read = (key) => {
  try {
    return localStorage.getItem("prism-" + key);
  } catch {
    return null;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem("prism-" + key, value);
  } catch {}
};
export function workspace(changeList) {
  const root = document.documentElement,
    main = document.querySelector("main");
  const mobileLogo = document.querySelector(".brand").cloneNode(true);
  mobileLogo.classList.add("mobileLogo");
  document.querySelector(".crumb").prepend(mobileLogo);
  const buttons = [...document.querySelectorAll(".sidebar nav button")];
  const panels = [...document.querySelectorAll("[data-pages]")];
  const keys = Object.keys(views);
  const route = () =>
    keys.includes(location.hash.slice(1)) ? location.hash.slice(1) : "overview";
  let current,
    board = "",
    model,
    context;
  const slim = matchMedia("(max-width:1100px)"),
    phone = matchMedia("(max-width:735px)");
  let compact = read("collapsed"),
    dark =
      read("theme") ??
      (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
  function preferences() {
    root.dataset.theme = dark;
    const closed =
      phone.matches || (compact == null ? slim.matches : compact === "true");
    root.classList.toggle("collapsed", closed);
    $("collapse").setAttribute("aria-expanded", String(!closed));
    $("collapse").title = closed ? "Expand sidebar" : "Collapse sidebar";
    $("collapse").setAttribute("aria-label", $("collapse").title);
    $("theme").setAttribute("aria-pressed", String(dark === "dark"));
    $("theme").title =
      dark === "dark" ? "Switch to light mode" : "Switch to dark mode";
    $("appearance").textContent = $("theme").title;
    $("density").textContent = $("collapse").title;
    $("density").parentElement.hidden = phone.matches;
    (phone.matches ? $("settings") : document.querySelector(".sidebar")).append(
      document.querySelector(".workspace"),
    );
  }
  $("collapse").onclick = () => {
    compact = String(!root.classList.contains("collapsed"));
    save("collapsed", compact);
    preferences();
  };
  $("theme").onclick = () => {
    dark = dark === "light" ? "dark" : "light";
    save("theme", dark);
    preferences();
  };
  slim.addEventListener("change", preferences);
  phone.addEventListener("change", preferences);
  preferences();
  function heading() {
    $("pageName").textContent = views[current][0];
    $("boardTitle").textContent =
      current === "overview" ? board : views[current][0];
    $("description").textContent = views[current][1];
    document.title = "Prism · " + views[current][0];
    if (model) details(current, model, context.report, context.r, go);
    if (current === "evidence" && model) {
      $("proof").replaceChildren(
        ...explain(model).map((group) => {
          const card = node("section", "");
          card.append(node("h2", group.label));
          for (const line of group.lines) card.append(node("p", line));
          if (!group.lines.length)
            card.append(node("p", "No calculation available for this check."));
          return card;
        }),
      );
    }
  }
  function show(key, focus = true) {
    if (current === "power" && key !== "power") {
      if (!$("network").hidden) $("clearSim").click();
      else $("treeB").click();
    }
    current = key;
    main.dataset.page = key;
    buttons.forEach((btn) => {
      if (btn.dataset.view === key) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    for (const panel of panels)
      panel.classList.toggle(
        "away",
        !panel.dataset.pages.split(" ").includes(key),
      );
    changeList(key === "history");
    heading();
    if (focus) {
      window.scrollTo(0, 0);
      $("boardTitle").focus({ preventScroll: true });
    }
  }
  function go(key) {
    if (route() !== key)
      try {
        history.pushState(null, "", "#" + key);
      } catch {
        location.hash = key;
      }
    show(key);
  }
  window.addEventListener("hashchange", () => show(route()));
  buttons.forEach((btn) => (btn.onclick = () => go(btn.dataset.view)));
  $("project").onclick = () => go("settings");
  main.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open],[data-click]");
    if (btn?.dataset.open) go(btn.dataset.open);
    if (btn?.dataset.click) $(btn.dataset.click).click();
    if (
      current === "overview" &&
      e.target.closest("button") &&
      e.composedPath().some((el) => el.id === "loads" || el.id === "railList")
    )
      go("power");
  });
  show(route(), false);
  function update(state, report, r, imported) {
    model = state;
    context = { report, r };
    board = $("projectName").textContent;
    heading();
    $("noLayout").hidden = !!state.positions || !imported;
    document
      .querySelector(".grid")
      .classList.toggle("extended", !!r.rails || imported);
    $("reviewProgress").textContent =
      report.tasks.filter((t) => t.done).length +
      " / " +
      report.tasks.length +
      " verified";
    $("reviewRows").replaceChildren(
      ...report.tasks.map((t) => {
        const row = node("button", "");
        const label = node("span", t.title);
        label.append(
          node(
            "small",
            t.refs.slice(0, 3).join(", ") +
              (t.refs.length > 3 ? " +" + (t.refs.length - 3) : ""),
          ),
        );
        const status = node(
          "b",
          t.done ? "Verified" : t.blocked ? "Blocked" : "Open",
          t.done ? "verified" : t.blocked ? "blocked" : "",
        );
        row.append(
          createElement(
            { power: Zap, thermal: Thermometer, mechanical: Weight }[t.id] ||
              Cpu,
          ),
          label,
          status,
        );
        row.onclick = () => {
          go("reviews");
          $("pick").value = "";
          $("pick").onchange();
          document.querySelector('[data-review="' + t.id + '"]')?.click();
        };
        return row;
      }),
    );
    if (!report.tasks.length)
      $("reviewRows").append(
        node("p", "No discipline reviews required for these changes."),
      );
    const { ambient, maxTemp, maxMass } = report.rules;
    $("limitsText").textContent =
      ambient +
      " °C ambient · " +
      maxTemp +
      " °C junction · " +
      maxMass +
      " g mass";
    $("editSettings").textContent = r.rails ? "Edit limits" : "Edit BOM";
    $("editSettings").disabled = state.canEdit === false;
    $("editSettings").onclick = () => $(r.rails ? "editor" : "import").click();
    $("loadDetails").replaceChildren();
    const consumers = r.rows.filter((p) =>
      r.rails ? p.role === "load" : p.ref !== "U1",
    );
    if (consumers.length) {
      const card = node("section", "");
      card.append(node("h2", "Saved load breakdown"));
      for (const p of consumers) {
        const row = node("div", "", "loadRow");
        row.append(
          node("b", p.ref),
          node("span", p.mpn || p.value || "—"),
          node("span", p.rail || p.input || (r.rails ? "—" : "U1")),
          node(
            "strong",
            (p.load ?? "—") +
              " mA" +
              (r.rails ? " steady · " + (p.peak ?? "—") + " mA peak" : ""),
          ),
        );
        card.append(row);
      }
      $("loadDetails").append(card);
    }
  }
  return { go, update };
}
