const CSV = require("papaparse");
const names = {
  ref: "Reference",
  mpn: "MPN",
  value: "Value",
  footprint: "Footprint",
  role: "Role",
  rail: "Rail",
  input: "InputRail",
  voltage: "Voltage_V",
  high: "MaxVoltage_V",
  limit: "Limit_mA",
  load: "Steady_mA",
  peak: "Peak_mA",
  eff: "Efficiency_pct",
  theta: "Theta_C_W",
  loss: "Loss_W",
  peakLoss: "PeakLoss_W",
  mass: "Mass_g",
  rds: "Rds_on_mOhm",
};
const example =
  Object.values(names).slice(0, -1).join(",") +
  "\n" +
  [
    "BT1,PACK,,,source,BAT,,6,8.4,1300,,,,,,,30",
    "VR1,BOOST,,,converter,HV,BAT,12,,800,,,90,40,,,6",
    "VR2,BUCK,,,converter,LV,BAT,3.3,,800,,,90,35,,,5",
    "M1,ACTUATOR,,,load,HV,,,,,300,500,,,,,7",
    "U8,LOGIC,,,load,LV,,,,,300,500,,,,,4",
    "SW1,SWITCH,,,series,HV,,,,,,,,,0.09,0.15,3",
    "L1,INDUCTOR,,,passive,,,,,,,,,,,,1",
  ].join("\n");
const normalize = (s) => s.toLowerCase().replace(/[\s_.%()-]/g, "");
const aliases = new Map(
  Object.entries(names).map(([k, v]) => [normalize(v), k]),
);
for (const [k, v] of Object.entries({
  ref: "ref",
  references: "ref",
  refdes: "ref",
  designator: "ref",
  designators: "ref",
  manufacturerpart: "mpn",
  manufacturerpartnumber: "mpn",
  manufacturerpn: "mpn",
  package: "footprint",
  qty: "qty",
  quantity: "qty",
  comment: "value",
  loadma: "load",
  steadyloadma: "load",
  peakloadma: "peak",
  efficiencypct: "eff",
  railvoltagev: "voltage",
  inputrailname: "input",
  efficiency: "eff",
  parentrail: "input",
}))
  aliases.set(k, v);
const roles = {
  source: ["rail", "voltage", "limit", "high"],
  converter: ["rail", "input", "voltage", "limit", "eff", "theta"],
  load: ["rail", "load", "peak"],
  passive: [],
  series: ["rail", "loss", "peakLoss", "rds", "theta"],
};
function read(csv) {
  if (typeof csv !== "string" || csv.length > 20000)
    throw Error("CSV size limit is 20,000 characters.");
  const { data, errors } = CSV.parse(csv.trim(), {
    delimiter: ",",
    skipEmptyLines: "greedy",
    transform: (v) => v.trim(),
  });
  if (errors.length || data.length < 2)
    throw Error("Check CSV quoting and rows.");
  const header = data.shift().map(normalize);
  const keys = header.map((s) =>
    s === "comment" && header.includes("value") ? undefined : aliases.get(s),
  );
  const known = keys.filter(Boolean);
  if (!keys.includes("ref") || new Set(known).size !== known.length)
    throw Error("Use one reference column and unique field names.");
  const parts = new Map();
  for (const row of data) {
    if (row.length !== keys.length)
      throw Error("Column count differs on " + row[0]);
    const raw = Object.fromEntries(
      keys.flatMap((k, i) => (k ? [[k, row[i]]] : [])),
    );
    const refs = raw.ref.split(/[,;\s]+/);
    if (raw.qty && (!/^\d+$/.test(raw.qty) || Number(raw.qty) !== refs.length))
      throw Error("List each reference for Qty at " + raw.ref);
    for (const ref of refs) {
      if (!/^[A-Za-z]+[0-9]+$/.test(ref) || parts.has(ref.toUpperCase()))
        throw Error("Invalid or duplicate reference " + ref);
      parts.set(ref.toUpperCase(), { ...raw, ref: ref.toUpperCase() });
    }
  }
  return parts;
}
function serialize(parts) {
  return CSV.unparse(
    [
      Object.values(names),
      ...[...parts.values()].map((p) =>
        Object.keys(names).map((k) => p[k] ?? ""),
      ),
    ],
    { newline: "\n" },
  );
}
function merge(csv, sidecar) {
  const rows = read(csv);
  for (const [ref, annotation] of read(sidecar)) {
    const original = rows.get(ref);
    if (!original) throw Error("No matching reference for " + ref);
    for (const [k, v] of Object.entries(annotation)) {
      if (!v || k === "qty") continue;
      if (original[k] && original[k] !== v)
        throw Error("Conflicting " + names[k] + " on " + ref);
      original[k] = v;
    }
  }
  return serialize(rows);
}
function parseExtended(csv) {
  const parts = read(csv);
  for (const [ref, p] of parts) {
    const row = { ref };
    for (const k of Object.keys(names).slice(1)) {
      const raw = p[k] || "";
      if (["mpn", "value", "footprint", "role", "rail", "input"].includes(k)) {
        row[k] = k === "role" ? raw.toLowerCase() : raw;
        continue;
      }
      if (
        raw &&
        (!/^(?:\d+\.?\d*|\.\d+)$/.test(raw) ||
          +raw > 1e9 ||
          (+raw < 1e-9 && +raw !== 0))
      )
        throw Error("Invalid " + names[k] + " at " + ref);
      row[k] = raw === "" ? null : +raw;
    }
    if (row.rds !== null && (row.loss !== null || row.peakLoss !== null))
      throw Error("Use resistance or fixed loss at " + ref);
    if (row.role === "regulator") row.role = "converter";
    if (row.role && !Object.hasOwn(roles, row.role))
      throw Error("Unknown role at " + ref);
    if (row.role)
      for (const k of Object.keys(names)
        .slice(5)
        .filter((k) => k !== "mass")) {
        if (row[k] !== null && row[k] !== "" && !roles[row.role].includes(k))
          throw Error(ref + " cannot use " + names[k] + " with " + row.role);
      }
    for (const k of ["limit", "voltage", "eff", "theta", "high"])
      if (row[k] === 0) throw Error(ref + " needs positive " + names[k]);
    if (
      row.eff > 100 ||
      (row.high && row.high < row.voltage) ||
      (row.peak !== null && row.peak < row.load) ||
      (row.peakLoss !== null && row.peakLoss < row.loss)
    )
      throw Error("Check efficiency, voltage range and peak values at " + ref);
    parts.set(ref, row);
  }
  return parts;
}
function constraints(input = {}) {
  const result = { ambient: 25, maxTemp: 125, maxMass: 100, ...input };
  for (const [key, val] of Object.entries(result))
    if (
      !["ambient", "maxTemp", "maxMass"].includes(key) ||
      !Number.isFinite(val) ||
      Math.abs(val) > 1e6
    )
      throw Error("Invalid project limit " + key);
  if (
    result.ambient < -273.15 ||
    result.maxTemp <= result.ambient ||
    result.maxMass <= 0
  )
    throw Error("Check ambient, junction limit and mass budget.");
  return result;
}
function solve(rows, options) {
  const { ambient, maxTemp, maxMass } = constraints(options);
  const switches = [];
  const producers = new Map(),
    missing = [],
    children = new Map();
  const add = (rail, p) => {
    if (!children.has(rail)) children.set(rail, []);
    children.get(rail).push(p);
  };
  for (const p of rows) {
    const required = [
      "mass",
      ...(!p.role
        ? ["role"]
        : p.role === "series"
          ? p.rds != null
            ? ["rail"]
            : ["rail", "loss", "peakLoss"]
          : roles[p.role].filter((k) => k !== "high")),
    ];
    if (!p.mpn && !p.value) required.push("mpn");
    for (const k of required)
      if (p[k] === null || p[k] === "") missing.push(p.ref + " · " + names[k]);
    if (["converter", "source"].includes(p.role) && p.rail) {
      if (producers.has(p.rail)) throw Error("Multiple drivers for " + p.rail);
      producers.set(p.rail, p);
    }
    if (p.input) add(p.input, p);
    if (["load", "series"].includes(p.role) && p.rail) add(p.rail, p);
  }
  for (const rail of children.keys())
    if (!producers.has(rail)) throw Error("No driver for rail " + rail);
  if (!rows.some((p) => p.role === "source")) missing.push("Add a source rail");
  if (!rows.some((p) => p.role === "load"))
    missing.push("Add at least one load");
  const solved = new Map(),
    visiting = new Set();
  function visit(rail) {
    if (visiting.has(rail)) throw Error("Cycle at " + rail);
    if (solved.has(rail)) return solved.get(rail);
    visiting.add(rail);
    const p = producers.get(rail),
      items = children.get(rail) || [];
    const outputs = items.map((item) => ({
      item,
      child: item.role === "converter" && item.rail ? visit(item.rail) : null,
    }));
    // Direct loads draw current on this rail. Child input power and series losses draw watts.
    function current(mode, v, includeR = true) {
      if (!v) return null;
      let total = 0;
      for (const { item, child } of outputs) {
        if (item.rds != null) continue;
        const amps =
          item.role === "load" ? item[mode === "peak" ? "peak" : "load"] : null;
        const watts = child
          ? child[mode + "Input"]
          : item.role === "series"
            ? item[mode === "peak" ? "peakLoss" : "loss"]
            : null;
        if (amps === null && watts === null) return null;
        total += amps ?? (watts * 1000) / v;
      }
      if (includeR) {
        const through = total / 1000;
        for (const { item } of outputs)
          if (item.rds != null) total += (through ** 2 * item.rds) / v;
      }
      if (!Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER)
        throw Error("Current out of range at " + rail);
      return +total.toPrecision(14);
    }
    const steady = current("steady", p.voltage),
      peak = current("peak", p.voltage);
    for (const { item } of outputs)
      if (item.role === "series") {
        const dissipate = (mode, fixed) => {
          if (item.rds == null) return fixed;
          const ma = current(mode, p.voltage, false);
          return ma == null ? null : ((ma / 1000) ** 2 * item.rds) / 1000;
        };
        const loss = dissipate("steady", item.loss);
        switches.push({
          role: "series",
          ref: item.ref,
          rail,
          loss,
          peakLoss: dissipate("peak", item.peakLoss),
          temp:
            loss == null || !item.theta ? null : ambient + loss * item.theta,
        });
      }
    const factor = p.role === "source" ? 1 : p.eff / 100;
    const watts = (i) =>
      i === null || !factor ? null : (i * p.voltage) / 1000 / factor;
    const steadyInput = watts(steady),
      peakInput = watts(peak);
    const loss = steadyInput === null ? null : steadyInput * (1 - factor);
    const temp =
      p.role !== "converter" || loss === null || !p.theta
        ? null
        : ambient + loss * p.theta;
    const result = {
      ...p,
      steady,
      peak,
      steadyInput,
      peakInput,
      temp,
      dissipation: loss,
      highPeak: p.high ? current("peak", p.high) : null,
      consumers: items.map((i) => i.ref),
    };
    solved.set(rail, result);
    visiting.delete(rail);
    return result;
  }
  const rails = [...producers.keys()].map(visit);
  const incomplete = rows.some(
    (p) =>
      !p.role ||
      (p.role !== "passive" && !p.rail) ||
      (p.role === "converter" && !p.input),
  );
  if (incomplete)
    for (const rail of rails)
      for (const k of [
        "peak",
        "steady",
        "highPeak",
        "steadyInput",
        "peakInput",
        "dissipation",
        "temp",
      ])
        rail[k] = null;
  const worst = rails
    .filter((r) => r.limit && r.peak !== null)
    .sort((a, b) => b.peak / b.limit - a.peak / a.limit)[0];
  if (incomplete) for (const s of switches) s.temp = s.loss = s.peakLoss = null;
  const hot = [...rails, ...switches]
    .filter((r) => r.temp !== null)
    .sort((a, b) => b.temp - a.temp)[0];
  const mass = rows.some((p) => p.mass === null)
    ? null
    : rows.reduce((s, p) => s + p.mass, 0);
  function metric(label, value, max, unit, incomplete = false) {
    return {
      label,
      value: value ?? null,
      max: max ?? null,
      unit,
      status:
        value != null && value > max
          ? "fail"
          : incomplete || value == null
            ? "unknown"
            : "pass",
    };
  }
  const checks = [
    metric(
      "Peak current" + (worst ? " · " + worst.ref : ""),
      worst?.peak,
      worst?.limit,
      "mA",
      missing.some((s) => !s.endsWith("Mass_g") && !s.endsWith("Theta_C_W")),
    ),
    metric("Component mass", mass, maxMass, "g"),
    metric(
      "Junction" + (hot ? " · " + hot.ref : ""),
      hot?.temp,
      maxTemp,
      "°C",
      incomplete ||
        rails.some((p) => p.role === "converter" && p.temp === null),
    ),
  ];
  if (
    !rows.some(
      (p) => p.role === "converter" || (p.role === "series" && p.theta),
    )
  )
    checks.pop();
  return { rails, checks, missing, switches };
}
module.exports = {
  constraints,
  read,
  parseExtended,
  merge,
  solve,
  example,
  serialize,
  names,
};
