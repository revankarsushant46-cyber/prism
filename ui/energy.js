import { node } from "./studio";
const fmt = (x) =>
  x == null ? "—" : x.toLocaleString("en-US", { maximumFractionDigits: 2 });
export function energy(
  rails,
  rows,
  switches,
  mode,
  selected,
  onRail,
  onLoad,
  simulating,
) {
  const root = document.getElementById("energy");
  const peak = mode === "peak",
    field = peak ? "peak" : "steady";
  const sources = rails.filter((r) => !r.input),
    byRail = new Map(rails.map((p) => [p.rail, p]));
  const demand = rows.filter((p) => p.role === "load" || p.role === "series");
  const items = [],
    links = [];
  let cursor = 0,
    maxDepth = 0;
  function place(part, depth, parent) {
    const rail = part.role === "source" || part.role === "converter";
    const children = rail
      ? [
          ...rails.filter((p) => p.input === part.rail),
          ...demand.filter((p) => p.rail === part.rail),
        ]
      : [];
    const current = rail ? part[field] : part[mode],
      voltage = rail ? part.voltage : byRail.get(part.rail)?.voltage;
    const watts =
      part.role === "series"
        ? switches.find((p) => p.ref === part.ref)?.[peak ? "peakLoss" : "loss"]
        : current == null || voltage == null
          ? null
          : (current * voltage) / 1000;
    const item = {
      part,
      depth,
      rail,
      current,
      watts,
      request: part.role === "converter" ? part[field + "Input"] : watts,
    };
    items.push(item);
    maxDepth = Math.max(maxDepth, depth);
    if (parent) links.push([parent, item]);
    const childrenPlaced = children.map((c) => place(c, depth + 1, item));
    item.row = children.length
      ? (childrenPlaced[0].row + childrenPlaced.at(-1).row) / 2
      : cursor++;
    return item;
  }
  sources.forEach((p) => place(p, 0));
  root.replaceChildren();
  if (!items.length) {
    root.append(
      node(
        "p",
        "Assign a source and connect the rails in Edit rails & limits to see energy flow.",
      ),
    );
    return;
  }
  const label = node("div", "", "flowCaption");
  const input = sources.every((p) => p[field + "Input"] != null)
    ? sources.reduce((t, p) => t + p[field + "Input"], 0)
    : null;
  label.append(
    node(
      "b",
      (simulating ? "Simulation" : "Board") +
        " · " +
        (peak ? "Coincident peak" : "Steady state"),
    ),
    node("span", fmt(input) + " W supplied"),
  );
  const viewport = node("div", "", "flowViewport"),
    canvas = node("div", "", "flowCanvas");
  const width = 226 * maxDepth + 170,
    height = cursor * 84 + 8;
  canvas.style.minWidth = width + "px";
  canvas.style.height = height + "px";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  canvas.append(svg);
  const max = Math.max(0.001, ...links.map(([, p]) => p.request || 0));
  for (const [a, b] of links) {
    const x = a.depth * 226 + 161,
      y = a.row * 84 + 46,
      end = b.depth * 226 + 9,
      to = b.row * 84 + 46;
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute(
      "d",
      "M" +
        x +
        " " +
        y +
        " C" +
        (x + 50) +
        " " +
        y +
        " " +
        (end - 50) +
        " " +
        to +
        " " +
        end +
        " " +
        to,
    );
    path.setAttribute("stroke-width", 2 + (8 * (b.request || 0)) / max);
    svg.append(path);
    if (b.request > 0) {
      const flow = path.cloneNode();
      flow.setAttribute("class", "spark");
      flow.setAttribute("stroke-width", "2");
      svg.append(flow);
    }
  }
  for (const { part: p, depth, row, rail, current, watts } of items) {
    const b = node("button", "", "flowNode");
    b.type = "button";
    b.style.setProperty("--indent", Math.min(5, depth) * 16 + "px");
    if (depth) b.classList.add("child");
    b.style.left = ((depth * 226 + 8) * 100) / width + "%";
    b.style.top = row * 84 + 12 + "px";
    b.style.width = (154 * 100) / width + "%";
    const loss = p.role === "series",
      over = rail && p.limit && current > p.limit;
    b.append(
      node("b", p.ref + " · " + (rail ? p.rail : p.value || p.mpn || p.role)),
      node(
        "span",
        fmt(watts) + " W" + (loss ? " loss" : " · " + fmt(current) + " mA"),
      ),
      node(
        "small",
        over
          ? "Over by " + fmt(current - p.limit) + " mA"
          : rail
            ? fmt(p.voltage) + " V · " + p.role
            : loss
              ? "Series loss"
              : p.rail + " load",
      ),
    );
    b.title = b.innerText;
    b.classList.toggle("overshoot", !!over);
    b.setAttribute("aria-pressed", String(rail && selected === p.rail));
    b.onclick = () => {
      if (rail || loss) onRail(p.rail);
      else onLoad(p.ref);
    };
    canvas.append(b);
  }
  viewport.append(canvas);
  root.append(
    label,
    viewport,
    node(
      "small",
      "Thicker paths carry more power. Converter blocks show output. Series branches show dissipation. Select a supply for details or a load to simulate.",
    ),
  );
}
