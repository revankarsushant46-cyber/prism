const { read, serialize } = require("./rails");
// Read exported KiCad S-expression netlists, not schematic drawings.
function pins(raw, contacts) {
  if (raw.length > 3000000) throw Error("Netlist exceeds 3 MB");
  const stack = [[]];
  for (const m of raw.matchAll(/\(|\)|"(?:\\.|[^"\\])*"|[^\s()"]+/g)) {
    const token = m[0],
      top = stack.at(-1);
    if (token === "(") {
      if (stack.length > 100) throw Error("Netlist nesting limit");
      const list = [];
      top.push(list);
      stack.push(list);
    } else if (token === ")") {
      if (stack.length < 2) throw Error("Malformed netlist");
      stack.pop();
    } else top.push(token.startsWith('"') ? token.slice(1, -1) : token);
  }
  const children = (row, k) =>
    row.filter((field) => Array.isArray(field) && field[0] === k);
  const get = (row, k) => children(row, k)[0]?.[1];
  const nets = children(stack[0][0] || [], "nets")[0];
  if (!nets || stack.length !== 1)
    throw Error("Expected KiCad S-expression .net export");
  const refs = new Map();
  for (const net of children(nets, "net")) {
    const name = get(net, "name");
    if (typeof name !== "string" || !name || /^unconnected-/i.test(name))
      continue;
    for (const node of children(net, "node")) {
      const ref = String(get(node, "ref")).toUpperCase();
      const pin = String(get(node, "pinfunction")).toUpperCase();
      if (contacts && get(node, "ref") && get(node, "pin") != null)
        contacts.push([ref, String(get(node, "pin")), name, String(get(node, "pinfunction") || "")]);
      const side = /^(VIN|VDD|VCC|VBAT|IN)$/.test(pin)
        ? "in"
        : /^(VOUT|OUT)$/.test(pin)
          ? "out"
          : null;
      if (!side) continue;
      if (!refs.has(ref)) refs.set(ref, { in: new Set(), out: new Set() });
      refs.get(ref)[side].add(name);
    }
  }
  return refs;
}
function bind(csv, raw) {
  const map = pins(raw),
    parts = read(csv);
  for (const [ref, p] of parts) {
    const fields = map.get(ref);
    if (!fields) continue;
    const role = p.role?.toLowerCase();
    function assign(k, options) {
      if (options.size !== 1) return;
      const [name] = options;
      if (p[k] && p[k] !== name)
        throw Error("Netlist conflict at " + ref + " " + k);
      p[k] = name;
    }
    if (role === "load") assign("rail", fields.in);
    if (role === "source") assign("rail", fields.out);
    if (["converter", "regulator"].includes(role)) {
      assign("input", fields.in);
      assign("rail", fields.out);
    }
  }
  return serialize(parts);
}
function contacts(raw) {
  const result = [];
  pins(raw, result);
  return validateContacts(result);
}

function validateContacts(list) {
  if (!Array.isArray(list) || JSON.stringify(list).length > 48000)
    throw Error("Netlist preview exceeds 48,000 characters. Import a smaller sheet or omit the netlist.");
  const seen = new Map();
  for (const row of list) {
    if (!Array.isArray(row) || row.length !== 4 ||
        row.some((v,i) => typeof v !== "string" || (i < 3 && !v) || v.length > 256))
      throw Error("Invalid netlist contact.");
    const key = JSON.stringify(row.slice(0,2));
    if (seen.has(key) && seen.get(key) !== row[2])
      throw Error("Conflicting nets on " + row[0] + " pin " + row[1]);
    seen.set(key, row[2]);
  }
  return list;
}
module.exports = { pins, bind, contacts, validateContacts };
