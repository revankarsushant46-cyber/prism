// Compact numeric geometry travels with the centroid file, including on reload.
const counts = new Map(
  Object.entries({
    rect: 4,
    line: 4,
    circle: 4,
    arc: 6,
    via: 3,
    track: 6,
    pad: 7,
  }),
);
function valid(row) {
  return (
    Array.isArray(row) &&
    counts.get(row[0]) === row.length - 1 &&
    row.slice(1).every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6)
  );
}
function geometry(raw) {
  const line = raw.split("\n", 1)[0];
  if (!line.startsWith("#PCB ")) return [];
  try {
    const data = JSON.parse(line.slice(5));
    return Array.isArray(data) && data.every(valid) ? data : [];
  } catch {
    return [];
  }
}
function embed(root, pos, one, children) {
  const data = [];
  const xy = (item, name) => {
    const [, x, y] = one(item, name);
    return [+x, -y];
  };
  const add = (...row) => {
    if (valid(row))
      data.push(
        row.map((v) => (typeof v === "number" ? Math.round(v * 1e5) / 1e5 : v)),
      );
  };
  for (const item of root) {
    if (!Array.isArray(item)) continue;
    const kind = item[0],
      layer = one(item, "layer")[1];
    if (layer === "Edge.Cuts") {
      const a = xy(item, "start"),
        b = xy(item, "end");
      if (kind === "gr_rect" || kind === "gr_line")
        add(kind.slice(3), ...a, ...b);
      if (kind === "gr_arc") add("arc", ...a, ...xy(item, "mid"), ...b);
      if (kind === "gr_circle") add("circle", ...xy(item, "center"), ...b);
      if (kind === "gr_poly") {
        const pts = children(one(item, "pts"), "xy");
        pts.forEach((p, i) => {
          const q = pts[(i + 1) % pts.length];
          add("line", +p[1], -p[2], +q[1], -q[2]);
        });
      }
    }
    if (kind === "segment" && ["F.Cu", "B.Cu"].includes(layer))
      add(
        "track",
        ...xy(item, "start"),
        ...xy(item, "end"),
        +one(item, "width")[1],
        Number(layer === "B.Cu"),
      );
    if (kind === "via") add("via", ...xy(item, "at"), +one(item, "size")[1]);
    if (kind === "footprint") {
      const [x, y] = xy(item, "at"),
        a = (Number(one(item, "at")[3] || 0) * Math.PI) / 180;
      for (const pad of children(item, "pad")) {
        const [dx, dy] = xy(pad, "at"),
          [, w, h] = one(pad, "size"),
          layers = one(pad, "layers");
        add(
          "pad",
          x + dx * Math.cos(a) - dy * Math.sin(a),
          y + dx * Math.sin(a) + dy * Math.cos(a),
          +w,
          +h,
          Number(one(pad, "at")[3] || 0),
          Number(pad[3] === "circle" || pad[3] === "oval"),
          layers.includes("*.Cu") ? 2 : Number(layers.includes("B.Cu")),
        );
      }
    }
  }
  if (!data.length) return pos;
  const full = "#PCB " + JSON.stringify(data) + "\n" + pos;
  // Fall back explicitly instead of saving a partial set of copper.
  return full.length <= 120000 ? full : "#GEOMETRY_LIMIT\n" + pos;
}
function projection(points, data, width, height) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  for (const [kind, x, y, u, v, m, n] of data) {
    xs.push(x);
    ys.push(y);
    if (kind === "circle") {
      const radius = Math.hypot(u - x, v - y);
      xs.push(x - radius, x + radius);
      ys.push(y - radius, y + radius);
    } else if (kind !== "via" && kind !== "pad") {
      xs.push(u);
      ys.push(v);
      if (kind === "arc") {
        xs.push(m);
        ys.push(n);
      }
    }
  }
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.max(...ys),
    b = Math.min(...ys);
  const scale = Math.min(
    (width - 128) / Math.max(1, r - l),
    (height - 128) / Math.max(1, t - b),
  );
  const x = (v) => width / 2 + (v - (l + r) / 2) * scale,
    y = (v) => height / 2 - (v - (t + b) / 2) * scale;
  return { x, y, scale, left: x(l), right: x(r), top: y(t), bottom: y(b) };
}
function connections(rows) {
  const drivers = new Map(
    rows
      .filter((p) => p.rail && ["converter", "source"].includes(p.role))
      .map((p) => [p.rail, p.ref]),
  );
  return rows.flatMap((p) => {
    const rail =
      p.role === "converter"
        ? p.input
        : p.role === "load" || p.role === "series"
          ? p.rail
          : null;
    return drivers.has(rail) ? [[drivers.get(rail), p.ref, rail]] : [];
  });
}
module.exports = { embed, geometry, projection, connections };
