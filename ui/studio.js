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
import { paint, railColor } from "./pcb";
import { geometry, connections } from "../src/pcb";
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
  const data = geometry(state.positions);
  const edges = data.some((d) =>
    ["line", "rect", "arc", "circle"].includes(d[0]),
  );
  let guides = !data.length && points.length <= 60;
  let zoom = 1;
  let labels = points.length <= 90;
  const labelToggle = button("Labels", () => {
    labels = !labels;
    draw();
  });
  const legend = node("div", "", "railLegend");
  const toggle = button("Power links", () => {
    guides = !guides;
    draw();
  });
  toggle.hidden = !connections(r.rows).length;
  const plus = button("+", () => {
    zoom = Math.min(4, zoom * 2);
    draw();
  });
  const minus = button("−", () => {
    zoom = Math.max(1, zoom / 2);
    draw();
  });
  plus.setAttribute("aria-label", "Zoom in on PCB");
  minus.setAttribute("aria-label", "Zoom out of PCB");
  header.append(
    node("h2", "PCB layout"),
    toggle,
    labelToggle,
    minus,
    plus,
    layer,
  );
  const info = node("small", "");
  const key = node("div", "", "boardKey");
  const stage = node("div", "", "stageMap");
  const viewport = node("div", "", "mapViewport");
  viewport.append(stage);
  const plot = node("div", "", "pcbPlot");
  plot.append(viewport, legend);
  panel.append(plot, detail);
  root.append(header, key, panel, info);
  let selected;
  function draw() {
    mapObserver?.disconnect();
    const visible = points.filter(
      (p) => layer.selectedIndex === 0 || p.side === layer.value,
    );
    labelToggle.setAttribute("aria-pressed", String(labels));
    stage.classList.toggle("noLabels", !labels);
    legend.replaceChildren();
    const refs = new Set(visible.map((p) => p.ref));
    const allLinks = connections(r.rows);
    if (guides) {
      const rails = [...new Set(allLinks.map((link) => link[2]))];
      rails.forEach((rail, i) => {
        if (
          !allLinks.some(
            ([a, b, k]) => rail === k && refs.has(a) && refs.has(b),
          )
        )
          return;
        const item = node("span", rail);
        item.style.setProperty("--keyColor", railColor(i));
        legend.append(item);
      });
    }
    toggle.setAttribute("aria-pressed", String(guides));
    plus.disabled = zoom === 4;
    minus.disabled = zoom === 1;
    key.textContent =
      (edges ? "KiCad edge geometry" : "Estimated outline") +
      "  ·  Top view  ·  " +
      visible.length +
      " placements" +
      (data.some((d) => d[0] === "pad")
        ? "  ·  KiCad pads"
        : "  ·  Symbolic packages");
    info.textContent =
      (state.positions.startsWith("#GEOMETRY_LIMIT")
        ? "Large KiCad board. Only placements were retained. "
        : "") +
      (data.length
        ? "KiCad preview shows supported geometry only. Verify routing in KiCad. "
        : "Component centres are to scale. Package sizes and outline are illustrative. ") +
      (guides && !toggle.hidden
        ? "Dashed lines show rail relationships, not copper. "
        : "") +
      "Dashed labels indicate the underside.";
    const canvas = node("canvas", "", "pcbCanvas");
    stage.replaceChildren(canvas);
    select.replaceChildren();
    detail.replaceChildren();
    if (!visible.length) {
      stage.append(node("p", "No components on this side."));
      return;
    }
    const btns = new Map();
    function choose(p) {
      selected = p;
      if (viewport.clientWidth) arrange();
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
        node(
          "p",
          [part?.footprint, part?.role, part?.input, part?.rail]
            .filter(Boolean)
            .join(" · "),
        ),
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
      const width = Math.max(260, viewport.clientWidth) * zoom;
      const height =
        Math.round(Math.max(440, Math.min(620, viewport.clientWidth * 0.83))) *
        zoom;
      const layout = labels
        ? labelLayout(points, visible, width, w, h, height)
        : { width, height, labels: [] };
      const { marks, size } = paint(
        canvas,
        points,
        visible,
        r.rows,
        data,
        selected,
        layout.width,
        layout.height,
        guides,
        (ref) => choose(visible.find((p) => p.ref === ref)),
      );
      const placed = [];
      const offsets = [
        [0, -1],
        [0, 1],
        [1, 0],
        [-1, 0],
        [1, -1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ];
      let compact = labels && visible.length <= 90;
      for (const m of marks) {
        if (!compact) break;
        const cxGap = size * 0.63 + w / 2,
          cyGap = size * 0.63 + h / 2 - 4;
        const loc = offsets
          .map(([i, j]) => ({ cx: m.x + i * cxGap, cy: m.y + j * cyGap }))
          .find(
            ({ cx, cy }) =>
              cx >= w / 2 &&
              cy >= h / 2 &&
              cx < layout.width - w / 2 &&
              cy < layout.height - h / 2 &&
              !placed.some(
                (q) =>
                  Math.abs(q.cx - cx) < w - 6 && Math.abs(q.cy - cy) < h - 10,
              ) &&
              !marks.some(
                (q) =>
                  Math.abs(q.x - cx) < cxGap - 3 &&
                  Math.abs(q.y - cy) < cyGap - 3,
              ),
          );
        if (loc) placed.push(loc);
        else compact = false;
      }
      layout.labels.forEach((l, i) =>
        Object.assign(
          l,
          { x: marks[i].x, y: marks[i].y },
          compact ? placed[i] : {},
        ),
      );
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
          width: Math.max(0, Math.hypot(cx - x, cy - y) - size * 0.62) + "px",
          marginLeft:
            ((cx - x) / Math.max(1, Math.hypot(cx - x, cy - y))) * size * 0.62 +
            "px",
          marginTop:
            ((cy - y) / Math.max(1, Math.hypot(cx - x, cy - y))) * size * 0.62 +
            "px",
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
        reuseContacts: !fresh,
        ...(fresh ? { contacts: [] } : {}),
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
