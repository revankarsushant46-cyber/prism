const { parseExtended, solve } = require("./rails");
const CSV = require("papaparse");
const columns = [
  "Reference",
  "MPN",
  "Load_mA",
  "Limit_mA",
  "Mass_g",
  "Loss_W",
  "Theta_C_W",
];
const demo = {};
demo.a =
  columns.join(",") +
  "\nU1,REG-1000,,1000,12,1,40\nU2,MCU-32,280,,18,,\nU3,RF-24,350,,24,,\nU4,ADC-16,110,,14,,\nD1,LED-0603,60,,4,,";
demo.b = demo.a.replace("REG-1000,,1000,12,1,40", "REG-700,,700,10,1.8,44");
demo.fix = demo.a.replace("REG-1000,,1000,12,1,40", "REG-900,,900,12,1.2,40");
function parse(csv) {
  if (typeof csv !== "string" || csv.length > 20000)
    throw Error("Use a CSV up to 20,000 characters.");
  const first =
    CSV.parse(csv.trim(), { delimiter: ",", preview: 1 }).data[0] || [];
  if (
    !first.every((k) => columns.includes(k.trim())) ||
    !first.includes("Load_mA")
  )
    return parseExtended(csv);
  const { data, errors } = CSV.parse(csv.trim(), {
    delimiter: ",",
    skipEmptyLines: true,
    transform: (s) => s.trim(),
  });
  const header = data.shift() || [];
  if (
    errors.length ||
    data.length < 2 ||
    !header.includes("Reference") ||
    new Set(header).size !== header.length ||
    header.some((x) => !columns.includes(x))
  )
    throw Error(
      "Check the CSV header and supply U1 and at least one load. Use the example format.",
    );
  const parts = new Map();
  for (const row of data) {
    if (row.length !== header.length)
      throw Error("Column count differs on " + row[0]);
    const [ref, mpn, ...fields] = columns.map(
      (k) => row[header.indexOf(k)] || "",
    );
    if (!/^[A-Z]+\d+$/.test(ref) || parts.has(ref))
      throw Error("Invalid or duplicate reference " + ref);
    const values = fields.map((v, i) => {
      if (!v) return null;
      if (
        !(i < 2 ? /^\d+$/ : /^\d+(\.\d+)?$/).test(v) ||
        Number(v) > Number.MAX_SAFE_INTEGER
      )
        throw Error("Invalid " + columns[i + 2] + " at " + ref);
      return Number(v);
    });
    const [load, limit, mass, loss, theta] = values;
    if (
      ref === "U1"
        ? load !== null || limit === 0 || theta === 0
        : limit !== null || loss !== null || theta !== null
    )
      throw Error("Check regulator and load fields at " + ref);
    parts.set(ref, { ref, mpn, load, limit, mass, loss, theta });
  }
  if (!parts.has("U1")) throw Error("Regulator U1 is required.");
  return parts;
}
const key = (p) =>
  JSON.stringify([...p].sort(([a], [b]) => a.localeCompare(b)));
function analyze(base, candidate, approved, options) {
  const rules = require("./rails").constraints(options);
  const a = parse(base),
    b = parse(candidate),
    rows = [...b.values()];
  const changed = [...new Set([...a.keys(), ...b.keys()])].filter(
    (k) => JSON.stringify(a.get(k)) !== JSON.stringify(b.get(k)),
  );
  if ("role" in rows[0]) {
    const result = solve(rows, rules);
    const state = result.checks.some((c) => c.status === "fail")
      ? "Blocked"
      : result.missing.length ||
          result.checks.some((c) => c.status === "unknown")
        ? "Data needed"
        : approved && key(b) === key(parse(approved))
          ? "Approved"
          : "Review required";
    return { ...result, state, changed, rows, original: [...a.values()] };
  }
  const { limit, loss, theta } = b.get("U1");
  const total = rows.reduce((n, p) => n + p.load, 0);
  if (!Number.isSafeInteger(total)) throw Error("Total current out of range");
  const load =
    !limit || rows.some((p) => !p.mpn || (p.ref !== "U1" && p.load === null))
      ? null
      : total;
  const mass = rows.some((p) => p.mass === null)
    ? null
    : rows.reduce((n, p) => n + p.mass, 0);
  const temp =
    loss === null || theta === null ? null : rules.ambient + loss * theta;
  function metric(label, value, max, unit) {
    return {
      label,
      value,
      max,
      unit,
      status: value === null ? "unknown" : value > max ? "fail" : "pass",
    };
  }
  const checks = [
    metric("Rail current", load, limit, "mA"),
    metric("Component mass", mass, rules.maxMass, "g"),
    metric("Junction estimate", temp, rules.maxTemp, "°C"),
  ];
  const signed = !!approved && key(b) === key(parse(approved));
  const state = checks.some((c) => c.status === "fail")
    ? "Blocked"
    : checks.some((c) => c.status === "unknown")
      ? "Data needed"
      : signed
        ? "Approved"
        : "Review required";
  return { state, changed, checks, rows, original: [...a.values()] };
}
function review(base, candidate, approved) {
  try {
    const r = analyze(base, candidate, approved);
    if (r.rails) return { ...r, status: r.state };
    const { value: load, max: limit } = r.checks[0];
    return {
      status:
        load === null
          ? "UNKNOWN"
          : load > limit
            ? "OVERLOAD"
            : approved && key(parse(approved)) === key(parse(candidate))
              ? "PASS"
              : "REVIEW",
      changed: r.changed,
      load,
      limit,
      margin: load === null ? null : limit - load,
    };
  } catch (e) {
    return { status: "INVALID", reason: e.message };
  }
}
module.exports = { review, analyze, demo, columns };
