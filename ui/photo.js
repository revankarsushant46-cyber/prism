import CSV from "papaparse";
import { node } from "./studio";
export async function photoDraft(file, host, csv) {
  const image = new Image();
  image.alt = "Board photo for manual component identification";
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  if (!host.isConnected) return;
  const message = node(
    "p",
    "Select a part on the photo, enter its printed reference and value or MPN, then add it. Only the CSV is saved. Markers are temporary and do not represent physical coordinates.",
  );
  const frame = node("div", "", "photoFrame"),
    fields = node("div", "", "photoFields"),
    stack = node("div", ""),
    error = node("small", "");
  error.setAttribute("role", "status");
  const inputs = ["Reference", "Value", "MPN", "Footprint"].map((name, i) => {
    const label = node("label", name),
      el = node("input", "");
    el.placeholder = ["R1", "10k", "Optional", "Optional"][i];
    el.maxLength = 100;
    label.append(el);
    fields.append(label);
    return el;
  });
  const button = (name, handler) => {
    const b = node("button", name);
    b.type = "button";
    b.onclick = handler;
    return b;
  };
  const parts = new Map();
  let point;
  function draw() {
    frame.replaceChildren(image);
    stack.replaceChildren();
    for (const [ref, { row, xy }] of parts) {
      if (xy) {
        const marker = node("span", ref);
        Object.assign(marker.style, xy);
        frame.append(marker);
      }
      stack.append(
        button("Remove " + ref, () => {
          parts.delete(ref);
          draw();
        }),
      );
    }
    csv.value = parts.size
      ? CSV.unparse([
          ["Reference", "Value", "MPN", "Footprint"],
          ...[...parts.values()].map((v) => v.row),
        ])
      : "";
    csv.readOnly = true;
  }
  image.onclick = (e) => {
    point = {
      left: (100 * e.offsetX) / image.clientWidth + "%",
      top: (100 * e.offsetY) / image.clientHeight + "%",
    };
    frame.querySelector(".pin")?.remove();
    const pin = node("span", "+", "pin");
    Object.assign(pin.style, point);
    frame.append(pin);
    inputs[0].focus({ preventScroll: true });
  };
  const add = button("Add part", () => {
    const row = inputs.map((i) => i.value.trim());
    row[0] = row[0].toUpperCase();
    if (
      !/^[A-Z]+\d+$/.test(row[0]) ||
      parts.has(row[0]) ||
      !(row[1] || row[2])
    ) {
      error.textContent =
        "Use a unique reference like R1 and enter a value or MPN.";
      return;
    }
    parts.set(row[0], { row, xy: point });
    point = null;
    draw();
    inputs.forEach((i) => (i.value = ""));
    error.textContent = parts.size + " parts in draft";
  });
  const done = button("Finish tagging", () => {
    if (!parts.size) {
      error.textContent = "Add at least one part.";
      return;
    }
    host.replaceChildren(
      node("small", "Photo draft ready. Review the CSV before applying."),
    );
    csv.readOnly = false;
  });
  host.replaceChildren(message, frame, fields, add, done, error, stack);
  draw();
}
