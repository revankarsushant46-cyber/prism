import { network } from "./network";
import { names, read, serialize, constraints } from "../src/rails";
import { placements, table, remap } from "../src/studio";
const $ = (id) => document.getElementById(id);
export function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = text;
  return n;
}
function button(text, click) {
  const b = node("button", text);
  b.type = "button";
  b.onclick = click;
  return b;
}
export const samplePos =
  "# Units = mm\n# Ref Val Package PosX PosY Rot Side\nBT1 Pack JST 6 24 90 top\nSW1 SW SO8 22 32 0 top\nVR1 Boost QFN 40 30 90 top\nVR2 Buck SO8 40 11 0 top\nM1 Motor JST 73 30 0 top\nU8 Logic QFN 66 11 45 top\nL1 Coil SMD 48 30 0 bottom";
import labelLayout from "../src/label-layout";
let mapObserver;
export function mapBoard(state, r) {
  mapObserver?.disconnect();
  const root = $("layout");
  root.replaceChildren();
  root.hidden = !state.positions;
  if (root.hidden) return;
  const points = placements(state.positions);
  const panel = node("div", "", "placement"),
    detail = node("div", "", "placeDetail");
  const select = node("select", "");
  select.setAttribute("aria-label", "Select placed component");
  const layer = node("select", "");
  layer.setAttribute("aria-label", "Placement side");
  for (const name of ["Both sides", "top", "bottom"])
    layer.add(new Option(name, name));
  const header = node("div", "", "line");
  header.append(node("h2", "Component placement"), layer);
  const stage = node("div", "", "stageMap");
  const viewport = node("div", "", "mapViewport");
  viewport.append(stage);
  panel.append(viewport, detail);
  root.append(
    header,
    panel,
    node(
      "small",
      "Dots show exact centres in top view. Dashed labels mark the underside. Shared centres do not establish physical contact.",
    ),
  );
  let selected;
  function draw() {
    mapObserver?.disconnect();
    const visible = points.filter(
      (p) => layer.selectedIndex === 0 || p.side === layer.value,
    );
    stage.replaceChildren();
    select.replaceChildren();
    detail.replaceChildren();
    if (!visible.length) {
      stage.append(node("p", "No components on this side."));
      return;
    }
    const btns = new Map();
    function choose(p) {
      selected = p;
      select.value = p.ref;
      const shared = visible.filter(
        (q) => q !== p && q.x === p.x && q.y === p.y,
      );
      for (const [ref, mark] of links)
        mark.classList.toggle("active", ref === p.ref);
      for (const [id, b] of btns)
        b.setAttribute("aria-pressed", String(p.ref === id));
      const part = r.rows.find((row) => row.ref === p.ref);
      const dist = (q) => Math.hypot(p.x - q.x, p.y - q.y);
      detail.replaceChildren(
        select,
        node(
          "h3",
          part?.mpn ||
            part?.value ||
            part?.footprint ||
            (part ? "Unnamed part" : "No BOM match"),
        ),
        node("p", p.x + " × " + p.y + " mm · " + p.angle + "° · " + p.side),
        ...(shared.length
          ? [
              node(
                "strong",
                "Shared centre · " +
                  shared.map((q) => q.ref + " (" + q.side + ")").join(", "),
              ),
            ]
          : []),
        node("small", "NEAREST PLACEMENTS"),
      );
      visible
        .filter((q) => q !== p)
        .sort((a, b) => dist(a) - dist(b))
        .slice(0, 4)
        .forEach((q) =>
          detail.append(
            button(q.ref + " · " + dist(q).toFixed(2) + " mm · " + q.side, () =>
              choose(q),
            ),
          ),
        );
    }
    const links = new Map();
    for (const p of visible) {
      const mark = node("span", "", "mapLink");
      links.set(p.ref, mark);
      stage.append(mark);
      const b = button(p.ref, () => choose(p));
      b.className = p.side;
      b.title =
        p.ref +
        " · " +
        p.side +
        " · " +
        p.x +
        ", " +
        p.y +
        " mm · " +
        p.angle +
        "°";
      b.style.setProperty("--rotation", -p.angle + "deg");
      stage.append(b);
      btns.set(p.ref, b);
      select.add(new Option(p.ref, p.ref));
    }
    select.onchange = () => choose(visible[select.selectedIndex]);
    choose(
      visible.includes(selected)
        ? selected
        : visible.find((p) => p.ref === r.changed[0]) || visible[0],
    );
    function arrange() {
      if (!viewport.clientWidth) return;
      const buttons = [...btns.values()];
      const w = Math.max(...buttons.map((b) => b.offsetWidth)) + 14;
      const h = Math.max(...buttons.map((b) => b.offsetHeight)) + 18;
      const layout = labelLayout(points, visible, viewport.clientWidth, w, h);
      stage.style.width = layout.width + "px";
      stage.style.height = layout.height + "px";
      layout.labels.forEach(({ x, y, cx, cy }, i) => {
        const b = buttons[i],
          mark = links.get(visible[i].ref);
        b.style.left = cx + "px";
        b.style.top = cy + "px";
        Object.assign(mark.style, {
          left: x + "px",
          top: y + "px",
          width: Math.hypot(cx - x, cy - y) + "px",
          transform: "rotate(" + Math.atan2(cy - y, cx - x) + "rad)",
        });
      });
    }
    mapObserver = new ResizeObserver(arrange);
    mapObserver.observe(viewport);
    arrange();
  }
  layer.onchange = draw;
  draw();
}
export function wizard() {
  const raw = $("csv").value;
  const [head, first] = table(raw);
  const target = $("mapper");
  target.replaceChildren(
    node(
      "p",
      "Match columns to Prism fields. Unmapped columns will be ignored.",
    ),
  );
  const selects = head.map((h, i) => {
    const key = h.toLowerCase().replace(/[^a-z0-9]/g, "");
    const label = node("label", h + " · " + first[i]);
    const select = node("select", "");
    select.add(new Option("Ignore", ""));
    for (const [k, v] of Object.entries({ ...names, qty: "Qty" })) {
      select.add(new Option(v, k));
      if (key === v.toLowerCase().replace(/[^a-z0-9]/g, "")) select.value = k;
    }
    if (["ref", "designator", "refdes", "references"].includes(key))
      select.value = "ref";
    if (key === "quantity") select.value = "qty";
    label.append(select);
    target.append(label);
    return select;
  });
  target.append(
    button("Use mapped columns", () => {
      try {
        if (raw !== $("csv").value)
          throw Error("CSV changed. Reopen the column mapper.");
        $("csv").value = remap(
          raw,
          selects.map((s) => s.value),
        );
        target.replaceChildren();
        $("error").textContent = "";
        $("importStatus").textContent =
          "Mapped " + read($("csv").value).size + " components.";
      } catch (e) {
        $("error").textContent = e.message;
      }
    }),
  );
}
export function editor(state, openForm, fresh = false) {
  const rows = fresh
    ? new Map([
        ["BT1", { ref: "BT1", value: "Battery", rail: "BAT", role: "source" }],
        [
          "VR1",
          {
            ref: "VR1",
            value: "Regulator",
            rail: "VCC",
            role: "converter",
            input: "BAT",
          },
        ],
        ["U2", { ref: "U2", value: "Load", role: "load", rail: "VCC" }],
      ])
    : read(state.bom);
  const rules = constraints(state.rules);
  openForm(
    "Design rules and rail assignments",
    '<div id="limits"></div><div id="linksPreview"></div><div id="editGrid"></div><button type="button" id="addRow">Add component</button><small>Use the same rail name on each load and its supply. Converters link their input to the upstream rail. Rds in mΩ assumes a full-rail series path. Leave fixed losses blank when using resistance.</small>',
    "Save changes",
    () => {
      const unique = new Map();
      for (const part of rows.values()) {
        const ref = part.ref.toUpperCase();
        if (!ref || unique.has(ref))
          throw Error("Every row needs a unique reference.");
        unique.set(ref, part);
      }
      return {
        type: "save",
        csv: serialize(unique),
        rules,
        positions: fresh ? "" : state.positions,
      };
    },
  );
  for (const [k, title] of Object.entries({
    ambient: "Ambient °C",
    maxTemp: "Max junction °C",
    maxMass: "Mass cap g",
  })) {
    const label = node("label", title),
      i = node("input", "");
    Object.assign(i, {
      type: "number",
      step: "any",
      required: true,
      value: rules[k],
    });
    i.oninput = () => {
      rules[k] = i.valueAsNumber;
      preview();
    };
    label.append(i);
    $("limits").append(label);
  }
  const grid = $("editGrid");
  const preview = network(rows, rules, grid, edit);
  function edit(p, key) {
    const item = node("details", ""),
      title = node("summary", p.ref + " · " + (p.mpn || p.value || "Part"));
    const fields = node("div", "", "fields");
    item.append(title, fields);
    for (const [k, name] of Object.entries(names)) {
      const label = node("label", name),
        i = node(k === "role" ? "select" : "input", "");
      if (k === "role")
        for (const role of [
          "",
          "source",
          "converter",
          "load",
          "series",
          "passive",
        ])
          i.add(new Option(role || "Choose role", role));
      i.dataset.field = k;
      i.value = p[k] ?? "";
      i.oninput = () => {
        p[k] = i.value.trim();
        preview();
        title.textContent = p.ref + " · " + (p.mpn || p.value || "Part");
      };
      label.append(i);
      fields.append(label);
    }
    fields.append(
      button("Remove row", () => {
        rows.delete(key);
        item.remove();
        preview();
      }),
    );
    grid.append(item);
    return item;
  }
  for (const [k, p] of rows) edit(p, k);
  preview();
  $("addRow").onclick = () => {
    const k = Symbol(),
      p = { ref: "" };
    rows.set(k, p);
    const item = edit(p, k);
    item.open = true;
    item.querySelector("input").focus();
  };
}
