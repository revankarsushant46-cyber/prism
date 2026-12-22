const CSV = require("papaparse");
const { names, parseExtended } = require("./rails");
const { placements } = require("./studio");
const children = (node, key) =>
  node.filter((x) => Array.isArray(x) && x[0] === key);
const one = (node, key) => children(node, key)[0] || [];
function parse(raw) {
  if (raw.length > 8000000) throw Error("KiCad file exceeds 8 MB.");
  const stack = [[]],
    tokens = /\s+|\(|\)|"(?:\\[\s\S]|[^"\\])*"|[^\s()"]+/gy;
  let count = 0;
  while (tokens.lastIndex < raw.length) {
    const m = tokens.exec(raw);
    if (!m || ++count > 1800000)
      throw Error("Malformed or oversized KiCad file.");
    const token = m[0],
      top = stack.at(-1);
    if (token === "(") {
      if (stack.length > 100) throw Error("KiCad nesting limit.");
      const list = [];
      top.push(list);
      stack.push(list);
    } else if (token === ")") {
      if (stack.length < 2) throw Error("Unexpected closing bracket.");
      stack.pop();
    } else if (!/^\s/.test(token))
      top.push(
        token.startsWith('"')
          ? token.slice(1, -1).replace(/\\(["\\])/g, "$1")
          : token,
      );
  }
  if (
    stack.length !== 1 ||
    stack[0].length !== 1 ||
    !Array.isArray(stack[0][0])
  )
    throw Error("Incomplete KiCad document.");
  return stack[0][0];
}
function extract(raw) {
  const root = parse(raw),
    pcb = root[0] === "kicad_pcb",
    sch = root[0] === "kicad_sch",
    net = root[0] === "export";
  if (!pcb && !sch && !net)
    throw Error("Choose a KiCad schematic, board or S-expression netlist.");
  if (sch && children(root, "sheet").length)
    throw Error(
      "Hierarchical design. Export a complete KiCad .net or BOM CSV to include every sheet.",
    );
  const parts = new Map(),
    positions = [],
    units = new Map();
  let excluded = 0;
  for (const p of net
    ? children(one(root, "components"), "comp")
    : children(root, sch ? "symbol" : "footprint")) {
    const f = new Map();
    for (const [, k, v] of children(p, "property"))
      if (typeof v === "string") f.set(k.toLowerCase(), v);
    for (const field of children(one(p, "fields"), "field"))
      if (typeof field.at(-1) === "string")
        f.set(String(one(field, "name")[1]).toLowerCase(), field.at(-1));
    for (const [, key, val] of children(p, "fp_text"))
      if (!f.has(key)) f.set(key, val);
    const ref = String(
      f.get("reference") || one(p, "ref")[1] || "",
    ).toUpperCase();
    if (
      ref.startsWith("#") ||
      one(p, "in_bom")[1] === "no" ||
      one(p, "dnp")[1] === "yes" ||
      one(p, "attr").some((x) => ["exclude_from_bom", "dnp"].includes(x)) ||
      children(p, "property").some((a) =>
        ["dnp", "exclude_from_bom"].includes(one(a, "name")[1]),
      )
    ) {
      excluded++;
      continue;
    }
    if (!/^[A-Z]+\d+$/.test(ref))
      throw Error(
        "Annotate components with unique references before import. Check " +
          (ref || "unnamed component") +
          ".",
      );
    const part = {
      ref,
      mpn: f.get("mpn") || f.get("manufacturer part number") || "",
      value: f.get("value") || one(p, "value")[1] || "",
      footprint: pcb
        ? p[1]
        : f.get("footprint") || one(p, "footprint")[1] || "",
    };
    for (const [k, label] of Object.entries(names).slice(4))
      if (f.has(label.toLowerCase())) part[k] = f.get(label.toLowerCase());
    const unit = one(p, "unit")[1];
    if (
      parts.has(ref) &&
      (!sch ||
        !unit ||
        units.get(ref).has(unit) ||
        JSON.stringify(parts.get(ref)) !== JSON.stringify(part))
    )
      throw Error("Conflicting or duplicate component " + ref);
    if (!units.has(ref)) units.set(ref, new Set());
    units.get(ref).add(unit);
    parts.set(ref, part);
    if (pcb) {
      const [, x, y, a = "0"] = one(p, "at"),
        side = one(p, "layer")[1];
      if (!x || !y || !["F.Cu", "B.Cu"].includes(side))
        throw Error("Check footprint position for " + ref);
      // KiCad board coordinates increase downward. Prism uses a Y-up placement plane.
      positions.push([ref, x, -Number(y), a, side]);
    }
  }
  if (!parts.size) throw Error("No populated components found.");
  const keys = Object.keys(names).filter(
    (k, i) => i < 4 || [...parts.values()].some((p) => p[k]),
  );
  const csv = CSV.unparse([
    keys.map((k) => names[k]),
    ...[...parts.values()].map((p) => keys.map((k) => p[k] ?? "")),
  ]);
  parseExtended(csv);
  let pos = positions.length
    ? CSV.unparse([["Ref", "X", "Y", "Rotation", "Side"], ...positions])
    : "";
  if (pos) {
    pos = require("./pcb").embed(root, pos, one, children);
    placements(pos);
  }
  return { csv, pos, count: parts.size, excluded };
}
module.exports = { extract };
