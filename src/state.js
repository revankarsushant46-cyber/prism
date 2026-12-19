const { impact, summary } = require("./impact");
const { demo, analyze } = require("./review");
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
    next.bom = op.csv;
    next.approved = null;
    const prior = impact(prev);
    next.reviews = {};
    for (const task of impact(next)) {
      const old = prior.find((t) => t.id === task.id);
      if (
        prev.base === next.base &&
        prev.positions === next.positions &&
        old?.done &&
        old.signature === task.signature
      )
        next.reviews[task.id] = old.review;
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
  next.events = [
    {
      who,
      at: new Date().toISOString(),
      type: op.type === "review" ? "review · " + op.domain : op.type,
      version: next.version,
      state: summary(next).state,
    },
    ...prev.events,
  ].slice(0, 30);
  return next;
}
module.exports = { initial, update };
