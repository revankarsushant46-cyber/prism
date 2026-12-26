const { impact, summary } = require("./impact");
const { demo, analyze } = require("./review");

const DOMAIN_LABELS = {
  power: "Electrical",
  thermal: "Thermal",
  mechanical: "Mechanical",
  firmware: "Firmware",
};

const fmtVal = (v) =>
  v == null ? "unknown" : Number(v.toFixed(2)).toLocaleString("en-US");

const revisionOf = (s) =>
  s?.revision ??
  s?.events?.find((e) => ["save", "reset"].includes(e.type))?.version ??
  0;

function initial() {
  return {
    base: demo.a,
    bom: demo.b,
    approved: demo.a,
    version: 0,
    events: [],
  };
}

function update(prev, op, who) {
  if (op.version !== prev.version)
    throw Error("Revision changed. Reload before continuing.");
  const prevApproved = Boolean(prev.approved && prev.approved === prev.bom);
  const invalidatedReviews = [];
  let next = { ...prev };
  if (op.type === "reset") next = initial();
  else if (op.type === "save") {
    next.base = op.base ?? prev.base;
    next.rules = require("./rails").constraints(op.rules ?? prev.rules);
    const result = analyze(next.base, op.csv, null, next.rules);
    if (op.positions !== undefined) {
      if (op.positions) require("./studio").placements(op.positions);
      next.positions = op.positions;
    }
    if (!result.rails && "role" in result.original[0]) next.base = demo.a;
    // Physical pin memberships are scoped to the imported revision.
    const oldRows = analyze(prev.base, prev.bom, null, prev.rules).rows;
    // A reused reference may refer to a different physical component.
    // Editor-only changes to operating limits keep evidence for unchanged parts.
    const oldByRef = new Map(oldRows.map(p => [p.ref,p]));
    const stable = new Set(result.rows.filter(p => {
      const old = oldByRef.get(p.ref);
      return old && ["mpn","footprint","value"].every(key => old[key] === p[key]);
    }).map(p => p.ref));
    const inherited = op.reuseContacts === true
      ? (prev.contacts || []).filter(([ref]) => stable.has(ref))
      : op.csv === prev.bom ? prev.contacts || [] : [];
    next.contacts = require("./netlist").validateContacts(op.contacts ?? inherited);
    const sameContacts = JSON.stringify(prev.contacts || []) === JSON.stringify(next.contacts);
    next.confirmations = require("./circuit").retain(oldRows, result.rows,
      sameContacts ? prev.confirmations || [] : [], op.confirm);
    next.bom = op.csv;
    next.approved = null;
    const prior = impact(prev);
    next.reviews = {};
    for (const task of impact(next)) {
      const old = prior.find((t) => t.id === task.id);
      if (
        sameContacts && prev.base === next.base &&
        prev.positions === next.positions &&
        old?.done &&
        old.signature === task.signature
      )
        next.reviews[task.id] = old.review;
      else if (old?.done) invalidatedReviews.push(task.title);
    }
  } else if (op.type === "review") {
    const item = impact(prev).find((t) => t.id === op.domain);
    if (!item || item.blocked || item.done)
      throw Error("This review cannot be signed.");
    if (typeof op.note !== "string" || !op.note.trim() || op.note.length > 350)
      throw Error("Add a verification note, up to 350 characters.");
    next.reviews = {
      ...prev.reviews,
      [item.id]: { who, note: op.note.trim(), at: new Date().toISOString() },
    };
    next.approved = null;
  } else if (op.type === "approve") {
    if (prevApproved) throw Error("This revision is already approved.");
    if (
      op.csv !== prev.bom ||
      impact(prev).some((t) => !t.done) ||
      analyze(prev.base, prev.bom, null, prev.rules).state !== "Review required"
    )
      throw Error("Approval requires a current, passing revision.");
    next.approved = prev.bom;
  } else throw Error("Unknown operation");

  next.version = prev.version + 1;
  if (["reset", "save"].includes(op.type)) next.revision = next.version;
  const report = summary(next);
  const rev =
    next.revision ??
    prev.events?.find((e) => ["save", "reset"].includes(e.type))?.version ??
    0;

  const changes = report.changes || [];
  const detail =
    op.type === "review"
      ? op.note.trim()
      : op.type === "approve"
        ? "Signed off Design R" +
          rev +
          (report.tasks.length
            ? " · " +
              report.tasks.filter((t) => t.done).length +
              " / " +
              report.tasks.length +
              " discipline reviews verified"
            : " · No discipline reviews required")
        : op.type === "reset"
          ? "Reset to demo board"
          : changes.length
            ? changes.length +
              " change" +
              (changes.length === 1 ? "" : "s") +
              " (" +
              changes
                .slice(0, 5)
                .map((c) => c.ref)
                .join(", ") +
              (changes.length > 5 ? ", …" : "") +
              ")"
            : "No BOM changes from Rev A";

  const invalidated = [];
  if (["save", "reset"].includes(op.type) && prevApproved)
    invalidated.push("Prior approval revoked");
  if (op.type === "save" && invalidatedReviews.length)
    invalidated.push("Reopened: " + invalidatedReviews.join(", "));

  next.events = [
    {
      who,
      at: new Date().toISOString(),
      type: op.type === "review" ? "review · " + op.domain : op.type,
      version: next.version,
      revision: rev,
      state: report.state,
      detail,
      checks: report.checks.map(
        (c) =>
          c.label +
          " " +
          fmtVal(c.value) +
          " / " +
          fmtVal(c.max) +
          " " +
          c.unit +
          " (" +
          c.status +
          ")",
      ),
      ...(invalidated.length ? { invalidated } : {}),
    },
    ...prev.events,
  ];
  // Retain the event behind every carried sign-off even after it ages out.
  // A domain can only be signed again after its old review is invalidated.
  const active = new Set(
    report.tasks.filter((t) => t.done).map((t) => "review · " + t.id),
  );
  next.events = next.events.filter((ev, i) => {
    const pinned = active.delete(ev.type);
    return i < 30 || pinned;
  });
  return next;
}

function eventLabel(type) {
  if (type === "approve") return "Final approval";
  if (type === "save") return "BOM saved";
  if (type === "reset") return "Demo reset";
  if (type?.startsWith("review · ")) {
    const domain = type.slice("review · ".length);
    return "Review · " + (DOMAIN_LABELS[domain] || domain);
  }
  return type || "Event";
}

function auditHistory(state) {
  const s = state || initial();
  const report = summary(s);
  const currentRevision = revisionOf(s);
  const approved = report.state === "Approved" && s.approved === s.bom;
  const raw = Array.isArray(s.events) ? s.events : [];

  // Infer revision for legacy events that predate event.revision
  let inferredRev = 0;
  const chrono = [...raw].reverse().map((ev) => {
    if (["save", "reset"].includes(ev.type))
      inferredRev = ev.revision ?? ev.version ?? inferredRev;
    const rev = ev.revision ?? inferredRev;
    return { ...ev, revision: rev };
  });

  let markedActive = false;
  const entries = chrono.reverse().map((ev) => {
    const kind = ev.type?.startsWith("review") ? "review" : ev.type;
    let approvalStatus = null;
    if (kind === "approve") {
      if (approved && !markedActive && ev.revision === currentRevision) {
        approvalStatus = "current";
        markedActive = true;
      } else {
        approvalStatus = "superseded";
      }
    }
    return {
      ...ev,
      kind,
      label: eventLabel(ev.type),
      approvalStatus,
      detail: ev.detail || "",
      checks: Array.isArray(ev.checks) ? ev.checks : [],
      invalidated: Array.isArray(ev.invalidated) ? ev.invalidated : [],
    };
  });

  const activeApproval =
    entries.find((e) => e.approvalStatus === "current") || null;
  const signed = report.tasks.filter((t) => t.done);
  const reviewsDone = signed.length;
  // Older releases may already have evicted the event. Preserve the note
  // without inventing a revision, event number or check snapshot.
  const recovered = signed
    .filter((t) => !raw.some((e) => e.type === "review · " + t.id))
    .map((t) =>
      [t.title, t.review.who, t.review.at, t.review.note].join(" · "),
    );
  return {
    revision: currentRevision,
    approved,
    state: report.state,
    activeApproval,
    recovered,
    truncated: s.version > raw.length,
    reviewsDone,
    reviewsTotal: report.tasks.length,
    entries,
  };
}

module.exports = { auditHistory, initial, update };
