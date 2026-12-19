import { flow } from "../src/tree";
const el = (id) => document.getElementById(id);
const put = (id, v) => (el(id).textContent = v);
const n = (v) => (v === null ? "—" : v.toLocaleString("en-US"));
let rev = "B",
  selected,
  delta = {},
  data,
  stamp;
export function tree(r, version) {
  data = r;
  if (stamp !== version) {
    stamp = version;
    rev = "B";
    delta = {};
    selected = null;
  }
  draw();
}
function draw() {
  const rows = rev === "B" ? data.rows : data.original;
  const { source, branches, total, margin } = flow(rows, delta);
  const picked = branches.find((p) => p.ref === selected) || branches[0];
  selected = picked.ref;
  const simulated = branches.some((p) => p.current !== p.load);
  for (const letter of ["A", "B"])
    el("tree" + letter).setAttribute("aria-pressed", String(letter === rev));
  put(
    "rail",
    "REV " + rev + "  /  " + (simulated ? "SIMULATION" : "SINGLE RAIL"),
  );
  put(
    "util",
    margin === null
      ? "Incomplete data"
      : Math.round((100 * total) / source.limit) + "% utilized",
  );
  put("source", source.mpn || "Unnamed");
  put("draw", n(total) + " / " + n(source.limit) + " mA");
  put(
    "balance",
    margin === null
      ? "Unknown margin"
      : n(Math.abs(margin)) + " mA " + (margin < 0 ? "over" : "spare"),
  );
  el("balance").className = margin < 0 ? "hot" : "";
  const list = el("loads"),
    links = el("links");
  const focused = list.contains(document.activeElement);
  list.replaceChildren();
  links.replaceChildren();
  const count = branches.length;
  branches.forEach((p, i) => {
    const on = p.ref === selected;
    const y = (300 * (i + 0.5)) / count;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M0 150 C90 150 98 " + y + " 200 " + y);
    path.setAttribute("stroke-width", String(2 + (p.share || 0) * 0.18));
    path.setAttribute("vector-effect", "non-scaling-stroke");
    path.setAttribute("class", p.current === 0 ? "off" : on ? "lit" : "");
    links.append(path);
    if (on && p.current) {
      const pulse = path.cloneNode();
      pulse.setAttribute("class", "pulse");
      pulse.setAttribute("stroke-width", "2");
      links.append(pulse);
    }
    const button = document.createElement("button");
    button.setAttribute("aria-pressed", String(on));
    const ref = document.createElement("b"),
      name = document.createElement("span"),
      value = document.createElement("strong");
    ref.textContent = p.ref;
    name.textContent = p.mpn || "Unknown";
    value.textContent = n(p.current) + " mA";
    button.append(ref, name, value);
    button.title = p.ref + " · " + name.textContent;
    button.onclick = () => {
      selected = p.ref;
      draw();
    };
    list.append(button);
    if (focused && on) button.focus({ preventScroll: true });
  });
  put("target", selected + " · " + (picked.mpn || "Unknown part"));
  put(
    "share",
    picked.share === null
      ? "Incomplete load data"
      : picked.share.toFixed(1) + "% of total demand",
  );
  const input = el("demand");
  input.max = Math.min(
    Number.MAX_SAFE_INTEGER - (total - picked.current),
    Math.max(1, picked.load * 2, source.limit || 0, picked.current),
  );
  input.value = picked.current ?? 0;
  input.disabled = total === null;
  put("ma", n(picked.current) + " mA");
  const fit = el("fit");
  fit.disabled = margin === null || margin >= 0 || picked.current + margin < 0;
  fit.onclick = () => change(picked.current + margin);
  const off = el("disableLoad");
  put("disableLoad", picked.current === 0 ? "Restore load" : "Switch off");
  off.disabled = total === null || (picked.current === 0 && picked.load === 0);
  off.onclick = () => change(picked.current === 0 ? picked.load : 0);
  el("restore").disabled = !simulated;
  put(
    "impact",
    margin === null
      ? "Complete the BOM to simulate this rail."
      : margin < 0
        ? picked.current + margin >= 0
          ? "Reduce " +
            selected +
            " by " +
            n(-margin) +
            " mA to reach the limit."
          : "Turning off " +
            selected +
            " alone would still leave " +
            n(-margin - picked.current) +
            " mA above the limit."
        : margin === 0
          ? "At the regulator limit. No current margin remains."
          : n(margin) + " mA of current capacity remains.",
  );
}
function change(value) {
  delta[selected] = value;
  draw();
}
export function bindTree() {
  el("demand").oninput = (e) => change(Number(e.target.value));
  el("restore").onclick = () => {
    delta = {};
    draw();
  };
  for (const letter of ["A", "B"])
    el("tree" + letter).onclick = () => {
      rev = letter;
      delta = {};
      draw();
    };
}
