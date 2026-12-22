import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { analyze } from "../src/review";
import { summary } from "../src/impact";
import { advice } from "../src/scenarios";
import { decision, explain, revision } from "../src/release";
import { auditHistory } from "../src/state";
import { names } from "../src/rails";
const maroon = rgb(0.42, 0.09, 0.21),
  ink = rgb(0.15, 0.11, 0.14),
  pale = rgb(0.97, 0.94, 0.95),
  white = rgb(1, 1, 1);
const num = (v) =>
  v == null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 3 });
export async function downloadReport(s, key) {
  const doc = await PDFDocument.create(),
    regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const title = (key || "Local workspace") + "   /   Design R" + revision(s);
  doc.setTitle("Prism engineering review · " + title);
  const r = analyze(s.base, s.bom, s.approved, s.rules),
    report = summary(s),
    gate = decision(s),
    audit = auditHistory(s);
  let page, y;
  const text = (t, x, y, size = 10, font = regular, color = ink) =>
    page.drawText(t, { x, y, size, font, color });
  const rect = (x, y, width, height, color) =>
    page.drawRectangle({ x, y, width, height, color });
  function next() {
    page = doc.addPage([595, 842]);
    rect(0, 776, 595, 66, maroon);
    text("prism", 38, 801, 23, bold, white);
    text("ENGINEERING REVIEW", 128, 804, 10, bold, white);
    text(title, 358, 804, 10, regular, white);
    rect(38, 43, 519, 1, pale);
    text(
      "Engineering estimate only   /   " +
        new Date().toISOString().slice(0, 10) +
        "   /   Verify against datasheets and test results.",
      38,
      26,
      9,
    );
    text(String(doc.getPageCount()), 540, 26, 9, bold);
    y = 743;
  }
  function room(h) {
    if (y - h < 48) next();
  }
  function heading(label) {
    room(60);
    y -= 8;
    text(label, 38, y, 15, bold, maroon);
    y -= 23;
  }
  const supported = new Set(regular.getCharacterSet());
  const clean = (t) =>
    Array.from(
      String(t)
        .replace(/[\r\n\t]/g, " ")
        .replaceAll("−", "-")
        .replaceAll("→", " to "),
      (c) =>
        supported.has(c.codePointAt(0))
          ? c
          : "[U+" + c.codePointAt(0).toString(16).toUpperCase() + "]",
    ).join("");
  function line(t, strong = false, indent = 0) {
    const f = strong ? bold : regular;
    let value = clean(t);
    while (value) {
      let n = Math.min(value.length, 125);
      while (n > 1 && f.widthOfTextAtSize(value.slice(0, n), 10) > 516 - indent)
        n--;
      if (n < value.length && value.lastIndexOf(" ", n) > n / 2)
        n = value.lastIndexOf(" ", n);
      room(15);
      text(value.slice(0, n), 38 + indent, y, 10, f);
      value = value.slice(n).trimStart();
      y -= 15;
    }
  }
  next();
  text(report.state, 38, y, 21, bold, maroon);
  y -= 23;
  line(
    !s.version
      ? "Example board · no saved revision"
      : gate.result
        ? "Prism release checks satisfied for this revision."
        : gate.errorMessage,
  );
  line(
    r.rows.length +
      " parts   /   " +
      r.changed.length +
      " changed   /   " +
      report.rules.ambient +
      " °C ambient   /   " +
      audit.reviewsDone +
      " of " +
      audit.reviewsTotal +
      " sign-offs",
  );
  heading("Engineering checks");
  const row = (cells, head = false) => {
    rect(38, y - 7, 519, 22, head ? maroon : pale);
    cells.forEach((v, i) =>
      text(
        clean(v),
        [46, 208, 305, 400, 491][i],
        y,
        9,
        bold,
        head ? white : ink,
      ),
    );
    y -= 24;
  };
  row(["Check", "Value", "Limit", "Margin", "Result"], true);
  for (const c of r.checks)
    row([
      c.label.slice(0, 26),
      ...[
        c.value,
        c.max,
        c.value == null || c.max == null ? null : c.max - c.value,
      ].map((n) => num(n) + " " + c.unit),
      c.status,
    ]);
  for (const m of r.missing || []) line("Missing · " + m);
  const fixes = advice(r, s);
  if (fixes.items.length) {
    heading("Design actions");
    for (const a of fixes.items) line(a);
    for (const a of fixes.options)
      line(
        a.label +
          " · simulated margins   /   " +
          a.checks
            .map((c) => num(c.max - c.value) + " " + c.unit)
            .join("   /   "),
      );
  }
  heading("Power tree");
  const graph = r.rails
    ? r.rails.map((a) => [
        a.ref + " · " + a.rail + " · " + num(a.voltage) + " V",
        r.rows
          .filter(
            (p) =>
              p.input === a.rail ||
              (!["source", "converter"].includes(p.role) && p.rail === a.rail),
          )
          .map((p) => p.ref + " · " + p.role),
      ])
    : [
        [
          "U1 · regulator",
          r.rows
            .filter((p) => p.ref !== "U1")
            .map((p) => p.ref + " · " + num(p.load) + " mA"),
        ],
      ];
  for (const [source, targets] of graph) {
    room(48);
    line(source, true);
    for (const target of targets) {
      room(15);
      rect(46, y + 3, 1, 15, maroon);
      rect(46, y + 3, 13, 1, maroon);
      line(target, false, 27);
    }
    y -= 5;
  }
  heading("Changes from baseline");
  if (!report.changes.length) line("No part changes.");
  for (const c of report.changes) {
    room(33);
    line(
      c.ref + " · " + (!c.before ? "Added" : !c.after ? "Removed" : "Modified"),
      true,
    );
    for (const k of Object.keys({ ...c.before, ...c.after }))
      if (k !== "ref" && c.before?.[k] !== c.after?.[k])
        line(
          (names[k] || k) +
            "   " +
            (c.before?.[k] ?? "—") +
            "  to  " +
            (c.after?.[k] ?? "—"),
          false,
          12,
        );
  }
  room(155);
  heading("Approval evidence");
  if (!report.tasks.length) line("No discipline reviews required.");
  for (const t of report.tasks) {
    room(40);
    line(
      t.title +
        " · " +
        (t.done ? "Verified" : t.blocked ? "Blocked" : "Pending") +
        " · " +
        t.refs.join(", "),
      true,
    );
    if (t.done) {
      line(t.review.who + " · " + new Date(t.review.at).toISOString());
      line(t.review.note);
    } else line(t.task);
  }
  const approval = audit.activeApproval;
  if (approval)
    line(
      "Final approval · " +
        approval.who +
        " · " +
        new Date(approval.at).toISOString(),
      true,
    );
  for (const g of explain(s)) {
    heading(g.label + " calculations");
    for (const detail of g.lines) line(detail);
  }
  const bytes = await doc.save(),
    a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  a.download = "Prism-" + (key || "local") + "-R" + revision(s) + ".pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
