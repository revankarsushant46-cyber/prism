const CSV = require("papaparse");
const { names, read, serialize } = require("./rails");
function table(raw) {
  if (typeof raw !== "string" || raw.length > 250000)
    throw Error("Input exceeds 250 kB character limit");
  const { data, errors } = CSV.parse(raw.trim(), {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t", "|"],
    transform: (s) => s.trim(),
  });
  if (
    errors.length ||
    data.length < 2 ||
    data.some((r) => r.length !== data[0].length)
  )
    throw Error("Check delimiter, quotes and column counts.");
  return data;
}
function remap(raw, fields) {
  const [header, ...rows] = table(raw);
  const keys = fields.filter(Boolean);
  if (
    !keys.includes("ref") ||
    new Set(keys).size !== keys.length ||
    fields.length !== header.length
  )
    throw Error("Map Reference and use each destination only once.");
  const mapped = CSV.unparse([
    keys.map((k) => names[k] || "Qty"),
    ...rows.map((row) => row.filter((_, i) => fields[i])),
  ]);
  read(mapped);
  return mapped;
}
// Carry circuit intent by designator. Device specifications require a matching identity.
function carry(raw, prior) {
  const before = read(prior),
    after = read(raw);
  for (const [ref, p] of after) {
    const old = before.get(ref);
    if (!old?.role) continue;
    const same =
      old.mpn &&
      p.mpn === old.mpn &&
      (old.footprint || "") === (p.footprint || "");
    if (p.role && p.role !== old.role) continue;
    for (const k of [
      "role",
      "rail",
      "input",
      "voltage",
      "high",
      "load",
      "peak",
      ...(same
        ? ["limit", "theta", "eff", "rds", "mass", "loss", "peakLoss"]
        : []),
    ]) {
      if (!p[k] && old[k]) p[k] = old[k];
    }
  }
  return serialize(after);
}
function placements(raw) {
  if (typeof raw !== "string" || raw.length > 250000)
    throw Error("Placement file too large.");
  const lines = raw
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const inches = lines.some((l) => /^#.*units?.*inch/i.test(l));
  const body = lines.filter((l) => !l.startsWith("#"));
  const data = /^Ref\s/i.test(body[0]) ? body.slice(1) : body;
  const coord = (v) => {
    const m = /^([-+]?(?:\d+\.?\d*|\.\d+))\s*(mm|in|inch|mil)?$/i.exec(v);
    if (!m || Math.abs(+m[1]) > 1e6) throw Error("Invalid coordinate " + v);
    return (
      +m[1] *
      (m[2]
        ? /^mm$/i.test(m[2])
          ? 1
          : /^mil$/i.test(m[2])
            ? 0.0254
            : 25.4
        : inches
          ? 25.4
          : 1)
    );
  };
  let values;
  if (lines.some((l) => /^#.*PosX/i.test(l)) || !/[;,\t]/.test(body[0])) {
    values = data.map((l) => {
      const r = l.split(/\s+/);
      if (r.length < 5) throw Error("Check KiCad position rows");
      return [r[0], ...r.slice(-4)];
    });
  } else {
    const [head, ...rows] = table(body.join("\n"));
    const cols = head.map((v) =>
      v
        .toLowerCase()
        .replace(/[^a-z]/g, "")
        .replace(/mm$/, ""),
    );
    const ids = [
      /^(ref|reference|designator|refdes)$/,
      /^(pos|mid|center)?x$/,
      /^(pos|mid|center)?y$/,
      /^(rot|rotation|angle)$/,
      /^(side|layer)$/,
    ].map((re) => cols.findIndex((k) => re.test(k)));
    if (ids.includes(-1))
      throw Error("Placement requires reference, X, Y, rotation and side.");
    values = rows.map((row) => ids.map((i) => row[i]));
  }
  if (!values.length || values.length > 1500)
    throw Error("Provide 1–1500 placements.");
  const seen = new Set();
  return values.map(([id, x, y, a, s]) => {
    const ref = id.toUpperCase(),
      side = /^(t|top|front|f\.cu|toplayer)$/i.test(s)
        ? "top"
        : /^(b|bottom|back|b\.cu|bottomlayer)$/i.test(s)
          ? "bottom"
          : null;
    if (!side || !ref || seen.has(ref) || !a || !Number.isFinite(+a))
      throw Error("Check placement " + ref);
    seen.add(ref);
    return { ref, x: coord(x), y: coord(y), angle: +a, side };
  });
}
module.exports = { table, remap, carry, placements };
