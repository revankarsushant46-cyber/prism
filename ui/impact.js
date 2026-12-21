const $ = (id) => document.getElementById(id);
const set = (id, text) => ($(id).textContent = text);
let active,
  filter = "";
const labels = {
  value: "Value",
  footprint: "Footprint",
  role: "Role",
  rail: "Rail",
  input: "Input rail",
  voltage: "Voltage (V)",
  high: "Maximum (V)",
  peak: "Peak (mA)",
  eff: "Efficiency (%)",
  peakLoss: "Peak loss (W)",
  rds: "Rds (mΩ)",
  mpn: "Part",
  mass: "Mass (g)",
  load: "Load (mA)",
  limit: "Limit (mA)",
  loss: "Loss (W)",
  theta: "Thermal resistance (°C/W)",
};
function diff(c) {
  if (!c.before || !c.after)
    return (c.before ? "Removed " : "Added ") + (c.before || c.after).mpn;
  return Object.entries(labels)
    .filter(([k]) => c.before[k] !== c.after[k])
    .map(
      ([k, label]) =>
        label + "  " + (c.before[k] ?? "—") + " → " + (c.after[k] ?? "—"),
    )
    .join("\n");
}
export function impactView(
  report,
  openForm,
  { snapshot, issue, example, events },
) {
  const { tasks, changes } = report;
  const pending = tasks.filter((t) => !t.done);
  set(
    "reviewCount",
    pending.length ? "· " + pending.length + " open" : "· No open checks",
  );
  set(
    "changedParts",
    changes.length + " changed " + (changes.length === 1 ? "part" : "parts"),
  );
  const pick = $("pick");
  pick.replaceChildren(
    new Option("All changes", ""),
    ...changes.map((c) => new Option(c.ref, c.ref)),
  );
  if (!changes.some((c) => c.ref === filter)) filter = "";
  pick.value = filter;
  pick.hidden = changes.length < 2;
  pick.onchange = () => {
    filter = pick.value;
    active = null;
    paint();
  };
  function paint() {
    const affected = tasks.filter((t) => !filter || t.refs.includes(filter));
    const chosen =
      affected.find((t) => t.id === active) ||
      affected.find((t) => !t.done) ||
      affected[0];
    const visible = changes.filter((c) => !filter || filter === c.ref);
    set(
      "difference",
      visible.map((c) => c.ref + "\n" + diff(c)).join("\n\n") ||
        "Identical to the baseline",
    );
    const list = $("branches");
    list.replaceChildren();
    for (const t of affected) {
      const btn = document.createElement("button");
      btn.dataset.review = t.id;
      btn.setAttribute("aria-pressed", String(t === chosen));
      const status = document.createElement("span");
      status.textContent = t.done ? "Verified" : t.blocked ? "Blocked" : "Open";
      status.className = t.done ? "verified" : t.blocked ? "stop" : "pending";
      btn.append(t.title, status);
      btn.onclick = () => {
        active = t.id;
        paint();
        list
          .querySelector("[aria-pressed=true]")
          .focus({ preventScroll: true });
      };
      list.append(btn);
    }
    set(
      "reason",
      chosen
        ? chosen.title + " · " + chosen.refs.join(", ")
        : "No affected disciplines",
    );
    set(
      "instruction",
      chosen?.task || "No review required for this selection.",
    );
    const c = chosen?.check;
    set(
      "evidence",
      chosen?.done
        ? chosen.review.note +
            " · " +
            chosen.review.who +
            " · " +
            new Date(chosen.review.at).toLocaleString()
        : c
          ? c.label +
            "   " +
            (c.value == null ? "—" : Number(c.value.toFixed(3))) +
            " / " +
            (c.max ?? "—") +
            " " +
            c.unit +
            (chosen.blocked ? " · Resolve before sign-off." : "")
          : chosen
            ? "Confirm manually against the datasheet."
            : "",
    );
    $("verify").hidden = !chosen || chosen.done || chosen.blocked;
    $("verify").onclick = () => {
      openForm(
        chosen.title + " review",
        '<p id="reviewTask"></p><label>Verification note<textarea id="note" required maxlength="350" placeholder="What did you check?"></textarea></label>',
        "Record review",
        () => ({ type: "review", domain: chosen.id, note: $("note").value }),
      );
      set("reviewTask", chosen.task);
    };
  }
  paint();
  $("export").onclick = () => {
    const lines = [
      "PRISM   /   " + (example || "Baseline → Candidate"),
      (issue || "Local workspace") + " · Design R" + snapshot.revision,
      snapshot.gate.result
        ? "Approved in Prism"
        : "Release held · " + snapshot.gate.errorMessage,
      "Approval time · " +
        (snapshot.approvedAt || "No current approval recorded"),
      "Margins are limit minus demand. Calculated estimates only.",
      ...snapshot.checks.map(
        (c) =>
          c.label +
          " · " +
          (c.margin == null
            ? "unknown"
            : Number(c.margin.toFixed(3)) + " " + c.unit + " margin"),
      ),
      "RECENT EVENTS (up to 30)",
      ...events.map((e) =>
        [e.at, e.type, e.state, "v" + e.version].join(" · "),
      ),
      "",
      "Saved design · " + report.state + " · record " + report.version,
      new Date().toISOString(),
      "",
      "CHANGES",
      ...changes.map((c) => c.ref + "\n" + diff(c)),
      "",
      "CHECKS",
      ...report.checks.map(
        (c) =>
          c.label +
          "  " +
          (c.value == null ? "—" : Number(c.value.toFixed(3))) +
          " / " +
          (c.max ?? "—") +
          " " +
          c.unit +
          " · " +
          c.status,
      ),
      "",
      "REVIEWS",
      ...tasks.map(
        (t) =>
          t.title +
          " (" +
          t.refs.join(", ") +
          ") · " +
          (t.done ? "verified" : t.blocked ? "blocked" : "open") +
          "\n" +
          t.task +
          (t.done
            ? "\n" + t.review.at + " · " + t.review.who + " · " + t.review.note
            : ""),
      ),
      "",
      ...(report.rails || []).map((p) =>
        [
          p.rail,
          p.ref,
          "steady mA",
          p.steady ?? "unknown",
          "peak mA",
          p.peak ?? "unknown",
          "limit mA",
          p.limit ?? "unknown",
          "Tj C",
          p.temp ?? "—",
        ].join(" "),
      ),
      ...(report.missing || []).map((m) => "Missing " + m),
      ...(report.switches?.map(
        (p) =>
          p.ref +
          " steady loss W " +
          p.loss +
          " peak loss W " +
          p.peakLoss +
          " junction °C " +
          (p.temp ?? "unknown"),
      ) || []),
      report.rules.ambient +
        " °C ambient. Saved data only. No fabrication certification.",
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([lines.join("\n")], { type: "text/plain" }),
    );
    a.download = "Prism-review-" + report.version + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
}
