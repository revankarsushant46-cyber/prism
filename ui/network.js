import { parseExtended, serialize, solve } from "../src/rails";
import { node } from "./studio";
const supplies = (p) => ["source", "converter"].includes(p.role);
const input = (p) => (p.role === "converter" ? "input" : "rail");
export function network(rows, rules, grid, edit) {
  const root = document.getElementById("linksPreview"),
    tools = node("div", "", "partsBar"),
    canvas = node("div", "", "wiring"),
    status = node("p", "", "draftStatus");
  status.setAttribute("role", "status");
  root.before(
    tools,
    node(
      "small",
      "Drop a new block on a supply to connect it. Drag a load or converter onto another supply to reconnect. Select a block to edit its fields.",
    ),
  );
  root.after(status);
  let moving = null;
  function drag(btn, item) {
    btn.draggable = true;
    btn.ondragstart = (e) => {
      moving = item;
      e.dataTransfer.setData("text/plain", btn.textContent);
    };
    btn.ondragend = () => (moving = null);
  }
  function add(role, parent) {
    const prefix = { source: "BT", converter: "VR", load: "LD" }[role];
    let n = 1;
    const used = [...rows.values()];
    while (
      used.some(
        (p) => p.ref.toUpperCase() === prefix + n || p.rail === prefix + n,
      )
    )
      n++;
    const ref = prefix + n,
      part = { ref, role, value: role };
    if (supplies(part)) part.rail = ref;
    if (role !== "source") part[input(part)] = parent?.rail || "";
    const key = Symbol();
    rows.set(key, part);
    const item = edit(part, key);
    item.open = true;
    draw();
    if (!parent) item.scrollIntoView({ block: "nearest" });
  }
  for (const [role, label] of [
    ["source", "Battery"],
    ["converter", "Converter"],
    ["load", "Load"],
  ]) {
    const b = node("button", "+ " + label);
    b.type = "button";
    drag(b, { role });
    b.onclick = () => add(role);
    tools.append(b);
  }
  root.ondragover = (e) => {
    if (moving?.role) e.preventDefault();
  };
  root.ondrop = (e) => {
    e.preventDefault();
    if (moving?.role) add(moving.role);
    moving = null;
  };
  function draw() {
    const all = [...rows.values()],
      active = all.filter((p) => p.role && p.role !== "passive"),
      sources = new Map(
        active.filter((p) => supplies(p) && p.rail).map((p) => [p.rail, p]),
      );
    const parent = (p) =>
      p.role === "source" ? null : sources.get(p[input(p)]);
    const depth = (p) => {
      let seen = new Set();
      while (parent(p) && !seen.has(p)) {
        seen.add(p);
        p = parent(p);
      }
      return seen.size;
    };
    const counts = new Map(),
      pos = new Map();
    for (const p of active) {
      const d = depth(p),
        i = counts.get(d) || 0;
      pos.set(p, [12 + d * 190, 12 + i * 78]);
      counts.set(d, i + 1);
    }
    canvas.replaceChildren();
    root.replaceChildren(canvas);
    canvas.style.width = Math.max(0, ...counts.keys()) * 190 + 174 + "px";
    canvas.style.height = Math.max(1, ...counts.values()) * 78 + 18 + "px";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    canvas.append(svg);
    let result;
    try {
      result = solve([...parseExtended(serialize(rows)).values()], rules);
      status.textContent = [
        "Draft",
        ...result.checks.map(
          (c) =>
            c.label +
            " " +
            (c.value == null
              ? "—"
              : Number(c.value.toFixed(2)) + " / " + c.max + " " + c.unit) +
            " · " +
            c.status,
        ),
        ...result.missing.slice(0, 2),
      ].join("   |   ");
    } catch (e) {
      status.textContent = "Draft · " + e.message;
    }
    for (const [p, [x, y]] of pos) {
      const src = pos.get(parent(p));
      if (src) {
        const path = document.createElementNS(svg.namespaceURI, "path");
        path.setAttribute(
          "d",
          "M" +
            (src[0] + 144) +
            " " +
            (src[1] + 31) +
            " H" +
            (x - 23) +
            " V" +
            (y + 31) +
            " H" +
            x,
        );
        svg.append(path);
      }
      const rail = result?.rails.find((s) => s.ref === p.ref);
      const b = node("button", "");
      b.type = "button";
      b.style.left = x + "px";
      b.style.top = y + "px";
      b.append(
        node("b", p.ref + " · " + (p.rail || "?")),
        node(
          "small",
          p.role +
            " · " +
            (rail?.peak != null
              ? Number(rail.peak.toFixed(1)) + " mA"
              : p.peak
                ? p.peak + " mA"
                : p.voltage
                  ? p.voltage + " V"
                  : "—"),
        ),
      );
      if (rail?.limit && rail.peak > rail.limit) b.className = "excess";
      b.onclick = () => {
        const item = grid.children[all.indexOf(p)];
        item.open = true;
        item.scrollIntoView({ block: "nearest" });
        item.querySelector("input").focus({ preventScroll: true });
      };
      if (p.role !== "source") drag(b, { part: p });
      if (supplies(p) && p.rail) {
        b.ondragover = (e) => {
          if (moving) {
            e.preventDefault();
            b.classList.add("receiving");
          }
        };
        b.ondragleave = () => b.classList.remove("receiving");
        b.ondrop = (e) => {
          e.preventDefault();
          e.stopPropagation();
          b.classList.remove("receiving");
          const m = moving;
          moving = null;
          if (!m) return;
          if (m.role) return add(m.role, p);
          const seen = new Set();
          for (let a = p; a && !seen.has(a); a = parent(a)) {
            if (a === m.part) {
              status.textContent =
                "Connection rejected · a rail cannot feed itself.";
              return;
            }
            seen.add(a);
          }
          const key = input(m.part),
            field = grid.children[all.indexOf(m.part)].querySelector(
              '[data-field="' + key + '"]',
            );
          field.value = p.rail;
          field.dispatchEvent(new Event("input"));
        };
      }
      canvas.append(b);
    }
  }
  return draw;
}
