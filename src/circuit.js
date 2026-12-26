// Source-of-truth boundaries: a pin membership is not a direction of power.
const producer = p => p.role === "source" || p.role === "converter";
const port = p => p.role === "converter" ? "input" :
  ["load","series"].includes(p.role) ? "rail" : null;

function family(p) {
  const label = [p.value,p.mpn,p.footprint].join(" ");
  if (/microcontroller|\bmcu\b|stm32|atmega|esp32|rp2040/i.test(label)) return "Controller";
  if (/sensor|accelerometer|gyroscope|bmp280|bme280|mpu6050/i.test(label)) return "Sensor";
  if (p.role === "source") return "Supply";
  if (p.role === "converter") return "Converter";
  if (p.role === "series") return "Series";
  const prefix = p.ref.match(/^[A-Z]+/)?.[0];
  return ({R:"Resistor", C:"Capacitor", L:"Inductor", J:"Connector", LED:"LED", D:"Diode",
    SW:"Switch", Q:"Transistor", U:"IC", IC:"IC", F:"Fuse"})[prefix] ||
    (p.role === "passive" ? "Passive" : p.role === "load" ? "Load" : "Unclassified");
}

function retain(previous, rows, confirmations, change) {
  const before = new Map(previous.map(p=>[p.ref,p]));
  const after = new Map(rows.map(p=>[p.ref,p]));
  function stable(id) {
    const a = before.get(id), b = after.get(id);
    return a && b && a.mpn && a.mpn === b.mpn &&
      a.footprint === b.footprint && a.role === b.role && a.value === b.value;
  }
  function matches(pair) {
    const [a,b] = pair.map(id=>after.get(id));
    return a && b && a !== b && producer(a) && a.rail && port(b) && a.rail === b[port(b)];
  }
  const result = confirmations.filter(pair => matches(pair) && pair.every(stable) &&
    before.get(pair[0]).rail === after.get(pair[0]).rail);
  if (change) {
    if (!Array.isArray(change) || change.length !== 2 || !matches(change))
      throw Error("Confirmation does not match a modeled power relationship.");
    return [...result.filter(pair=>pair[1] !== change[1]), change];
  }
  return result;
}

function circuit(report, state) {
  const legacy = !report.rails;
  const rows = report.rows.map(p=>legacy ? {...p,role:p.ref==="U1"?"source":"load",rail:"Legacy U1"} : {...p});
  const solved = new Map((report.rails || []).map(p=>[p.ref,p]));
  const parts = new Map(rows.map(p=>[p.ref,{...p,kind:family(p),solved:solved.get(p.ref)}]));
  const drivers = new Map(rows.filter(p=>producer(p)&&p.rail).map(p=>[p.rail,p.ref]));
  const groups = new Map(), nets = new Map(), links = [], suggestions = new Map();
  const outputs = new Map(), inputs = [];
  for (const part of parts.values()) {
    if (!groups.has(part.kind)) groups.set(part.kind,[]);
    groups.get(part.kind).push(part.ref);
    const key = port(part), from = key && drivers.get(part[key]);
    if (from) links.push({from,to:part.ref,name:part[key],evidence:
      state.confirmations?.some(([a,b])=>a===from && b===part.ref) ? "Confirmed" : "Declared"});
  }
  for (const [ref,pin,net,fn] of state.contacts || []) {
    if (!nets.has(net)) nets.set(net,new Map());
    const members = nets.get(net);
    if (!members.has(ref)) members.set(ref,[]);
    members.get(ref).push(pin + (fn ? " · "+fn : ""));
    if (/^(VOUT|OUT)$/i.test(fn) && parts.has(ref) && producer(parts.get(ref))) {
      if (!outputs.has(net)) outputs.set(net,new Set());
      outputs.get(net).add(ref);
    }
    if (/^(VIN|VDD|VCC|VBAT|IN)$/i.test(fn)) inputs.push([ref,net]);
  }
  for (const [ref,net] of inputs) {
    const ids=outputs.get(net);
    if (!parts.has(ref) || ids?.size !== 1 || ids.has(ref)) continue;
    const from=[...ids][0];
    if (!suggestions.has(ref)) suggestions.set(ref,new Set());
    suggestions.get(ref).add(from);
  }
  return {parts,groups,nets,links,suggestions,drivers,legacy};
}
module.exports = {circuit,retain,port,producer};
