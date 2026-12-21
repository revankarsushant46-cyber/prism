import { checklist, decision, explain, plan, revision } from "../src/release";
import { analyze } from "../src/review";
import { node } from "./studio";
const $ = (id) => document.getElementById(id);
const fmt = (n) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const STAGE_LABELS = {
  pass: "Passed",
  fail: "Blocked",
  pending: "Action needed",
  ready: "Ready",
  locked: "Locked",
};

function renderChecklist(state) {
  const host = $("releaseChecklist");
  if (!host) return;
  const info = checklist(state);
  const unsavedForge = FORGE && state.version === 0;
  host.replaceChildren();

  const head = node("div", "", "line checklistHead");
  head.append(
    node("strong", "Release checklist · Design R" + info.revision),
    node(
      "span",
      unsavedForge
        ? "Unsaved demo · Save to enable Jira release"
        : info.ready
          ? FORGE
            ? "Ready for Jira release (3 / 3)"
            : "Local review approved (3 / 3)"
          : info.completed + " / " + info.total + " stages complete",
      "checklistSummary " +
        (unsavedForge ? "is-pending" : info.ready ? "is-pass" : "is-pending"),
    ),
  );

  const list = node("ol", "", "stageList");
  for (const [index, stage] of info.stages.entries()) {
    const status =
      unsavedForge && stage.id === "approval" && stage.status === "ready"
        ? "locked"
        : stage.status;
    const detail =
      unsavedForge && stage.id === "approval"
        ? "Save the demo board first to unlock Jira release approval"
        : stage.detail;

    const item = node("li", "", "stageCard stage-" + status);
    const btn = node("button", "", "stageBtn");
    btn.type = "button";

    const top = node("div", "", "stageTop");
    const num = node(
      "span",
      status === "pass" ? "✓" : status === "fail" ? "!" : String(index + 1),
      "stageNum",
    );
    const title = node("b", stage.title, "stageTitle");
    const badge = node("span", STAGE_LABELS[status] || status, "stageBadge");
    top.append(num, title, badge);

    const desc = node("p", detail, "stageDetail");
    btn.append(top, desc);

    btn.onclick = () => {
      if (stage.id === "checks") {
        $("gate")?.click();
      } else if (stage.id === "reviews") {
        const pick = $("pick");
        pick.value = "";
        pick.onchange();
        $("impactPanel")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      } else if (status === "ready") {
        const action = $("action");
        action?.scrollIntoView({ behavior: "smooth", block: "center" });
        action?.focus();
      } else {
        $("gate")?.click();
      }
    };

    item.append(btn);
    list.append(item);
  }

  host.append(head, list);
}

export function releasePanel(state, report, issue) {
  if (FORGE) {
    const fresh = state.version === 0;
    $("ask").hidden = fresh;
    $("ask").onclick = async () => {
      try {
        const { rovo } = await import("@forge/bridge");
        if (!(await rovo.isEnabled()))
          throw Error("Rovo is disabled on this site.");
        await rovo.open({
          type: "forge",
          agentName: "Prism PCB Reviewer",
          agentKey: "prism-reviewer",
          prompt:
            "Review " +
            issue +
            ". Report the saved revision and gate first. Explain the limiting component, signed margins, affected reviews and next action. Separate assumptions from saved results.",
        });
      } catch (e) {
        $("message").textContent = e.message;
      }
    };
    $("seed").hidden = !fresh;
    $("message").textContent = fresh
      ? "Unsaved demo. Save a board to enable Jira tasks and Rovo."
      : "";
  }
  const gate = decision(state),
    tasks = plan(state);
  const dialog = $("releaseDialog"),
    body = $("releaseBody");
  function show(title) {
    $("releaseTitle").textContent = title;
    body.replaceChildren();
    dialog.showModal();
  }
  $("releaseClose").onclick = () => dialog.close();
  $("reviewVersion").textContent = "Design R" + revision(state);
  $("gate").onclick = () => {
    show("Release decision");
    body.append(
      node("h3", gate.result ? "Checks passed" : gate.errorMessage, "verdict"),
    );
    for (const c of explain(state)) {
      const group = node("details", "");
      group.open = c.status !== "pass";
      group.append(
        node(
          "summary",
          c.label +
            " · " +
            fmt(c.value) +
            " / " +
            fmt(c.max) +
            " " +
            c.unit +
            " · " +
            c.status,
        ),
      );
      for (const line of c.lines) group.append(node("p", line));
      body.append(group);
    }
    body.append(
      node(
        "small",
        "Saved board only. Simulated values are excluded. Enforcement requires an administrator to attach Prism to the Jira transition.",
      ),
    );
  };
  $("compare").onclick = () => {
    show("Revision comparison");
    const old = analyze(state.base, state.base, null, state.rules);
    const grid = node("div", "", "revGrid");
    for (const heading of ["Engineering check", "Baseline", "Candidate"])
      grid.append(node("b", heading));
    const labels = ["Current margin", "Component mass", "Highest junction"];
    for (const [i, label] of labels.entries()) {
      grid.append(node("strong", label));
      for (const c of [old.checks[i], report.checks[i]]) {
        const cell = node(
          "span",
          !c || c.value == null
            ? "—"
            : fmt(i === 0 ? c.max - c.value : c.value) + " " + c.unit,
        );
        if (c?.status === "fail") cell.className = "stop";
        if (c) cell.append(node("small", c.label));
        grid.append(cell);
      }
    }
    body.append(
      grid,
      node(
        "small",
        "Both designs use the current project limits. Current margin uses each design’s most utilized supply.",
      ),
    );
    for (const part of report.changes) {
      const type = !part.before
        ? "Added"
        : !part.after
          ? "Removed"
          : "Modified";
      const line = node("div", "", "deltaLine");
      line.append(
        node("b", part.ref + " · " + type),
        node(
          "span",
          (part.before?.mpn || part.before?.value || "—") +
            " → " +
            (part.after?.mpn || part.after?.value || "—"),
        ),
      );
      body.append(line);
    }
    if (!report.changes.length) body.append(node("p", "No BOM changes."));
  };
  const button = $("eco");
  button.textContent = "Review tasks (" + tasks.length + ")";
  button.onclick = () => {
    show("Engineering change tasks");
    if (FORGE && !state.version) {
      body.append(node("p", "Save the demo or import a revision first."));
      return;
    }
    if (!tasks.length) {
      body.append(node("p", "No open discipline reviews."));
      return;
    }
    body.append(
      node(
        "small",
        FORGE
          ? "Create selected subtasks under " +
              issue +
              ". Each description includes the saved check values shown below."
          : "Download selected task drafts for this revision. This preview has no Jira connection.",
      ),
    );
    const selections = tasks.map((t) => {
      const label = node("label", "", "taskLabel"),
        box = node("input", "");
      box.type = "checkbox";
      box.checked = true;
      box.value = t.domain;
      label.append(box, t.title);
      body.append(label, node("p", t.description, "taskEvidence"));
      return box;
    });
    const run = node(
        "button",
        FORGE ? "Create selected Jira subtasks" : "Download task drafts",
        "primary",
      ),
      status = node("p", "");
    status.setAttribute("role", "status");
    if (FORGE && state.canEdit === false) {
      run.disabled = true;
      status.textContent =
        "Edit Issues permission required to create subtasks.";
    }
    run.onclick = async () => {
      const domains = selections.filter((b) => b.checked).map((b) => b.value);
      if (!domains.length) {
        status.textContent = "Select at least one review.";
        return;
      }
      if (!FORGE) {
        const out = tasks
          .filter((t) => domains.includes(t.domain))
          .map((t) => t.title + "\n" + t.description)
          .join("\n\n");
        const a = node("a", "");
        a.href = URL.createObjectURL(new Blob([out], { type: "text/plain" }));
        a.download = "Prism-R" + revision(state) + "-tasks.txt";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        return;
      }
      run.disabled = true;
      try {
        const { invoke } = await import("@forge/bridge");
        const response = await invoke("board", {
          type: "tasks",
          version: state.version,
          domains,
        });
        status.textContent = response.results
          .map((r) => r.title + " · " + r.status + " " + (r.key || ""))
          .join("\n");
      } catch (e) {
        status.textContent = e.message;
      } finally {
        run.disabled = false;
      }
    };
    body.append(status, run);
  };
  renderChecklist(state);
}
