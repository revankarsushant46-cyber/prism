import { projection, connections } from "../src/pcb";
export const railColor = (i) =>
  ["#ffe197", "#8be4fb", "#ffa2ce", "#a5efcd"][i % 4];
const tau = Math.PI * 2;
function arc(c, x, y, a, b, u, v) {
  const d = 2 * (x * (b - v) + a * (v - y) + u * (y - b));
  if (!d) return;
  const i = x * x + y * y,
    j = a * a + b * b,
    k = u * u + v * v;
  const ox = (i * (b - v) + j * (v - y) + k * (y - b)) / d,
    oy = (i * (u - a) + j * (x - u) + k * (a - x)) / d;
  c.moveTo(x, y);
  c.arc(
    ox,
    oy,
    Math.hypot(x - ox, y - oy),
    Math.atan2(y - oy, x - ox),
    Math.atan2(v - oy, u - ox),
    d < 0,
  );
}
function glyph(c, part, x, y, angle, size, back, active, stack) {
  c.save();
  c.translate(x, y);
  c.rotate((-angle * Math.PI) / 180);
  c.scale(size / 32, size / 32);
  const key = [part.footprint, part.value, part.ref].join(" ").toLowerCase();
  const gold = "#efbe78",
    ink = "#191923",
    silver = "#bac8cc";
  function box(x, y, w, h, fill, stroke) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
    if (stroke) {
      c.strokeStyle = stroke;
      c.strokeRect(x, y, w, h);
    }
  }
  function ring(r, fill, stroke) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.stroke();
    }
  }
  c.lineWidth = 1.4;
  if (active) {
    c.lineWidth = 2.3;
    ring(24, "#ffd78022", "#ffda86");
    c.lineWidth = 1.4;
  }
  if (back) {
    c.setLineDash([3, 3]);
    ring(20, null, "#8ce5ff");
    c.setLineDash([]);
  }
  if (/ring|case\d|mountinghole/.test(key)) {
    ring(17, null, silver);
    ring(14, null, silver);
  } else if (/heatsink|heat.?sink|\bhs\d/.test(key)) {
    for (let i = -16; i <= 16; i += 4) box(i - 1, -16, 2, 32, silver);
    box(-17, 14, 34, 3, "#7c8694");
  } else if (/piezo|buzzer|\bbz\d/.test(key)) {
    ring(17, gold, silver);
    ring(14, ink, silver);
    ring(10, "#444655", gold);
    ring(5, "#15141b", silver);
  } else if (/led/.test(key)) {
    box(-14, -10, 28, 20, gold);
    box(-10, -11, 20, 22, "#eee9db", silver);
    ring(7, "#ffbd43", "#fff");
  } else if (part.role === "source" || /battery|pack-/.test(key)) {
    box(-14, -9, 28, 18, ink, silver);
    box(14, -4, 3, 8, gold);
    for (let i = -11; i < 10; i += 6) box(i, -6, 4, 12, "#95d8da");
  } else if (/switch|reed|\bsw\d/.test(key)) {
    box(-19, -3, 38, 6, gold);
    box(-13, -8, 26, 16, ink, silver);
    box(-9, -5, 9, 10, silver);
  } else if (/jst|header|conn|\bj\d/.test(key)) {
    box(-15, -9, 30, 18, ink, silver);
    for (let i of [-8, 8]) {
      box(i - 5, -5, 10, 10, gold);
      box(i - 2, -2, 4, 4, ink);
    }
  } else if (/\b[crl]\d|resistor|capacitor|inductor/.test(key)) {
    box(-12, -6, 24, 12, silver);
    box(-7, -6, 14, 12, /\bc\d|capacitor/.test(key) ? "#bb9265" : ink);
  } else if (
    /qfn|soic|sot|\b(ic|u|vr)\d|buck|boost/.test(key) ||
    part.role === "converter"
  ) {
    for (let side = 0; side < (/qfn/.test(key) ? 4 : 2); side++) {
      c.save();
      c.rotate(
        (side * Math.PI) / 2 + (!/qfn/.test(key) && side ? Math.PI / 2 : 0),
      );
      for (let i = -9; i <= 9; i += 6) box(i - 1.6, -17, 3.2, 7, gold);
      c.restore();
    }
    box(-12, -12, 24, 24, ink, "#acabb7");
    box(-9, -9, 3, 3, silver);
    box(-5, -1, 10, 2, "#646072");
  } else {
    box(-10, -8, 20, 16, ink, silver);
    box(-7, -5, 4, 4, gold);
  }
  if (stack) {
    c.setLineDash([4, 3]);
    ring(21, null, "#ffcf82");
  }
  c.restore();
}
export function paint(
  canvas,
  points,
  visible,
  rows,
  data,
  selected,
  width,
  height,
  guides,
  choose,
) {
  const dpr = Math.min(2, devicePixelRatio || 1, 4096 / width, 4096 / height);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  const v = projection(points, data, width, height),
    { x, y, scale } = v;
  const native = data.some((d) =>
    ["rect", "line", "circle", "arc"].includes(d[0]),
  );
  const parts = new Map(rows.map((p) => [p.ref, p]));
  const marks = visible.map((p) => ({ ...p, x: x(p.x), y: y(p.y) }));
  const byRef = new Map(marks.map((p) => [p.ref, p]));
  const sides = new Set(visible.map((p) => (p.side === "top" ? 0 : 1)));
  const left = Math.min(width / 2 - 98, v.left - 44),
    top = Math.min(height / 2 - 92, v.top - 44),
    w = width - left * 2,
    h = height - top * 2;
  const mask = c.createLinearGradient(0, top, width, height);
  mask.addColorStop(0, "#89334f");
  mask.addColorStop(0.5, "#641e3a");
  mask.addColorStop(1, "#42172e");
  c.fillStyle = mask;
  c.strokeStyle = "#de9a9b";
  c.lineWidth = 1.5;
  if (!native) {
    c.beginPath();
    c.moveTo(left + 14, top);
    c.lineTo(left + w - 14, top);
    c.lineTo(left + w, top + 14);
    c.lineTo(left + w, top + h - 14);
    c.lineTo(left + w - 14, top + h);
    c.lineTo(left + 14, top + h);
    c.lineTo(left, top + h - 14);
    c.lineTo(left, top + 14);
    c.closePath();
    c.fill();
    c.setLineDash([6, 4]);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = "#ffd2c72c";
    for (let a = left + 12; a < left + w - 6; a += 16)
      for (let b = top + 12; b < top + h - 6; b += 16) c.fillRect(a, b, 1, 1);
  }
  for (const [type, a, b, d, e, f, g, s] of data) {
    c.beginPath();
    c.lineWidth = 1.6;
    c.strokeStyle = "#f8bd8b";
    if (type === "line") {
      c.moveTo(x(a), y(b));
      c.lineTo(x(d), y(e));
    }
    if (type === "arc") arc(c, x(a), y(b), x(d), y(e), x(f), y(g));
    if (type === "rect") c.rect(x(a), y(b), (d - a) * scale, (b - e) * scale);
    if (type === "circle")
      c.arc(x(a), y(b), Math.hypot(d - a, e - b) * scale, 0, tau);
    if (type === "track") {
      if (!sides.has(g)) continue;
      c.lineWidth = Math.max(0.6, scale * Math.abs(f));
      c.strokeStyle = g ? "#68c5df" : "#df758a";
      c.moveTo(x(a), y(b));
      c.lineTo(x(d), y(e));
    }
    if (type === "via") {
      c.arc(x(a), y(b), (Math.abs(d) * scale) / 2, 0, tau);
    }
    if (type === "pad") {
      if (s !== 2 && !sides.has(s)) continue;
      c.save();
      c.translate(x(a), y(b));
      c.rotate((-f * Math.PI) / 180);
      c.fillStyle = "#ffcc79";
      if (g)
        c.ellipse(
          0,
          0,
          (Math.abs(d) * scale) / 2,
          (Math.abs(e) * scale) / 2,
          0,
          0,
          tau,
        );
      else c.rect((-d * scale) / 2, (-e * scale) / 2, d * scale, e * scale);
      c.fill();
      c.restore();
      continue;
    }
    c.stroke();
  }
  if (guides) {
    const rails = new Map();
    for (const [a, b, rail] of connections(rows)) {
      if (!rails.has(rail)) rails.set(rail, railColor(rails.size));
      const u = byRef.get(a),
        t = byRef.get(b);
      if (!u || !t) continue;
      c.strokeStyle = rails.get(rail);
      c.lineWidth = selected.ref === a || selected.ref === b ? 2.5 : 1.4;
      c.setLineDash([5, 4]);
      c.beginPath();
      c.moveTo(u.x, u.y);
      c.lineTo(t.x, t.y);
      c.stroke();
      c.setLineDash([]);
    }
  }
  const physical = data.some((d) => d[0] === "pad");
  const size = Math.max(
    9,
    Math.min(38, Math.sqrt((w * h) / marks.length) * 0.32),
  );
  const grouped = new Map();
  for (const m of marks) {
    const key = m.x + "," + m.y;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(m);
  }
  for (const group of grouped.values()) {
    const m =
      group.find((p) => p.ref === selected.ref) ||
      group.find((p) => p.side === "top") ||
      group[0];
    if (!physical)
      glyph(
        c,
        parts.get(m.ref) || m,
        m.x,
        m.y,
        m.angle,
        size,
        m.side === "bottom",
        m.ref === selected.ref,
        group.length > 1,
      );
    else {
      c.beginPath();
      c.arc(m.x, m.y, m.ref === selected.ref ? 13 : 3, 0, tau);
      c.lineWidth = 2;
      c.strokeStyle = m.ref === selected.ref ? "#ffeb99" : "#dfcedc";
      c.stroke();
    }
  }
  canvas.onclick = (ev) => {
    const m = marks.reduce((best, p) =>
      Math.hypot(ev.offsetX - p.x, ev.offsetY - p.y) <
      Math.hypot(ev.offsetX - best.x, ev.offsetY - best.y)
        ? p
        : best,
    );
    if (
      Math.hypot(ev.offsetX - m.x, ev.offsetY - m.y) > Math.max(size * 0.65, 12)
    )
      return;
    const group = grouped.get(m.x + "," + m.y);
    choose(
      group[(group.findIndex((q) => q.ref === selected.ref) + 1) % group.length]
        .ref,
    );
  };
  const mm = 10 ** Math.floor(Math.log10(86 / scale)),
    len = mm * scale;
  c.fillStyle = "#e2d6df";
  c.font = "11px monospace";
  c.fillRect(16, height - 12, len, 1);
  for (const dx of [0, len]) c.fillRect(16 + dx, height - 16, 1, 5);
  c.fillText(Number(mm.toPrecision(3)) + " mm", 24 + len, height - 9);
  return { marks, size: physical ? 12 : size };
}
