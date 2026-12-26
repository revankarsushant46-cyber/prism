import { energy } from "./energy";
import { extract } from "../src/kicad";
import { photoDraft } from "./photo";
import { bind, contacts } from "../src/netlist";
import { wizard, samplePos } from "./studio";
import { carry } from "../src/studio";
import { read, serialize, merge, example, solve } from "../src/rails";
const $ = (id) => document.getElementById(id);
const fmt = (v) =>
  v == null ? "—" : Number(v.toFixed(2)).toLocaleString("en-US");
function node(tag, value, cls) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = value;
  return n;
}
function download(rows, name) {
  for (const p of rows.values())
    if (Object.values(p).some((v) => /^[=+@-]/.test(v))) {
      throw Error("Remove spreadsheet formula prefixes before exporting CSV.");
    }
  const link = node("a", "");
  link.href = URL.createObjectURL(
    new Blob([serialize(rows)], { type: "text/csv" }),
  );
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export function showRails(r, state) {
  const section = $("network");
  section.hidden = !r.rails;
  document.querySelector(".power").hidden = !!r.rails;
  document.querySelector(".grid").classList.toggle("extended", !!r.rails);
  if (!r.rails) return;
  $("gaps").textContent = r.missing.length
    ? "Missing inputs · " + r.missing.join("   /   ")
    : "";
  $("gaps").hidden = !r.missing.length;
  $("sheet").onclick = () => {
    try {
      download(read(state.bom), "Prism-engineering");
    } catch (e) {
      $("message").textContent = e.message;
    }
  };
  const voltage = $("volts");
  voltage.replaceChildren();
  const overrides = new Map();
  let selected = r.rails[0]?.rail;
  const loads = r.rows.filter(
    (p) => p.role === "load" && p.load != null && p.peak != null,
  );
  let mode = "load",
    changes = new Map();
  $("simulation").hidden = !loads.length;
  $("consumer").replaceChildren(
    ...loads.map((p) => new Option(p.ref + " · " + (p.mpn || p.value), p.ref)),
  );
  function control() {
    if (!loads.length) return;
    const p = loads[$("consumer").selectedIndex],
      q = changes.get(p.ref) || p;
    const input = node("input", ""),
      out = node("output", fmt(q[mode]) + " mA");
    Object.assign(input, {
      type: "range",
      id: "loadSlider",
      step: "any",
      min: mode === "load" ? 0 : q.load,
      max: mode === "load" ? q.peak : Math.max(1, p.peak * 2),
      value: q[mode],
    });
    $("profile").replaceChildren(
      mode === "load" ? "Steady current" : "Peak current",
      out,
      input,
    );
    $("continuous").setAttribute("aria-pressed", String(mode === "load"));
    $("coincident").setAttribute("aria-pressed", String(mode === "peak"));
    selected = p.rail;
    input.oninput = () => {
      const value = +input.value;
      changes.set(p.ref, { ...q, [mode]: value });
      out.textContent = fmt(value) + " mA";
      draw();
    };
    draw();
  }
  $("consumer").onchange = control;
  $("continuous").onclick = () => {
    mode = "load";
    control();
  };
  $("coincident").onclick = () => {
    mode = "peak";
    control();
  };
  $("clearSim").onclick = () => showRails(r, state);
  function draw() {
    const simulated = r.rows.map((p) => changes.get(p.ref) || p);
    const { rails, switches } = solve(
      simulated.map((p) =>
        overrides.has(p.ref) ? { ...p, voltage: overrides.get(p.ref) } : p,
      ),
      state.rules,
    );
    const prior = $("energy").querySelector(".flowViewport");
    const scroll = [prior?.scrollLeft || 0, prior?.scrollTop || 0];
    energy(
      rails,
      simulated,
      switches,
      mode,
      selected,
      (rail) => {
        selected = rail;
        draw();
        $("railInfo").scrollIntoView({ block: "nearest" });
      },
      (ref) => {
        if (loads.some((p) => p.ref === ref)) {
          $("consumer").value = ref;
          control();
          $("loadSlider").focus();
          $("simulation").scrollIntoView({ block: "nearest" });
        } else $("editor").click();
      },
      changes.size || overrides.size,
    );
    const viewport = $("energy").querySelector(".flowViewport");
    if (viewport) viewport.scrollTo(...scroll);
    const preview = $("simResult");
    preview.replaceChildren();
    for (const stage of [...rails, ...switches]) {
      const loss = stage.dissipation ?? stage.loss;
      const peak =
        stage.peak != null && stage.limit != null
          ? fmt(stage.limit - stage.peak) + " mA peak margin"
          : "";
      const result = node(
        "div",
        stage.ref +
          " · " +
          (stage.role === "source"
            ? peak
            : fmt(loss) +
              " W steady loss · " +
              fmt(stage.temp) +
              " °C" +
              (peak ? " · " + peak : "")),
      );
      if (
        (stage.peak != null && stage.limit && stage.peak > stage.limit) ||
        (stage.temp != null && stage.temp > (state.rules?.maxTemp ?? 125))
      )
        result.className = "warning";
      preview.append(result);
    }
    const network = $("railList");
    network.replaceChildren();
    const sources = rails.filter((p) => p.role === "source" || !p.input);
    function branch(p, depth) {
      const card = node("button", "");
      card.type = "button";
      card.style.setProperty("--level", Math.min(depth, 4));
      card.setAttribute("aria-pressed", String(p.rail === selected));
      const over = p.peak != null && p.limit != null && p.peak > p.limit;
      const label = node("span", p.ref + " · " + p.rail);
      label.append(
        node(
          "small",
          fmt(p.voltage) + " V" + (p.input ? " from " + p.input : " source"),
        ),
      );
      const values = node("span", fmt(p.steady) + " mA");
      values.append(node("small", "Steady"));
      const peak = node("span", fmt(p.peak) + " mA", over ? "over" : "");
      peak.append(node("small", "Peak"));
      const margin = node(
        "span",
        p.limit == null || p.peak == null
          ? "—"
          : (over ? "−" : "+") + fmt(Math.abs(p.limit - p.peak)) + " mA",
        over ? "over" : "",
      );
      margin.append(node("small", "Margin"));
      card.append(label, values, peak, margin);
      card.onclick = () => {
        selected = p.rail;
        draw();
        [...network.children]
          .find((x) => x.getAttribute("aria-pressed") === "true")
          ?.focus({ preventScroll: true });
      };
      network.append(card);
      for (const child of rails)
        if (child.input === p.rail) branch(child, depth + 1);
    }
    sources.forEach((p) => branch(p, 0));
    const info = $("railInfo");
    info.replaceChildren();
    const current = rails.find((p) => p.rail === selected);
    if (!current) {
      network.append(
        node("p", "Add source and converter rows to map power distribution."),
      );
      return;
    }
    info.append(
      node("h3", current.rail + " · " + current.mpn),
      node("p", "Current limit  " + fmt(current.limit) + " mA"),
    );
    if (current.role === "converter") {
      info.append(
        node(
          "p",
          "Steady loss  " +
            fmt(current.dissipation) +
            " W  ·  Junction  " +
            fmt(current.temp) +
            " °C",
        ),
      );
    } else if (current.high)
      info.append(
        node(
          "p",
          "At " + current.high + " V  ·  " + fmt(current.highPeak) + " mA peak",
        ),
      );
    info.append(node("small", "DOWNSTREAM  /  STEADY → PEAK"));
    for (const ref of current.consumers) {
      const p =
        switches.find((q) => q.ref === ref) ||
        simulated.find((q) => q.ref === ref);
      const child = rails.find((q) => q.ref === ref);
      const [lo, hi, units] = child
        ? [child.steadyInput, child.peakInput, "W input"]
        : p.role === "series"
          ? [p.loss, p.peakLoss, "W loss"]
          : [p.load, p.peak, "mA"];
      info.append(
        node("p", ref + "   " + fmt(lo) + " → " + fmt(hi) + " " + units),
      );
    }
  }
  for (const p of r.rails.filter((p) => p.high > p.voltage && p.voltage)) {
    const label = node("label", "Simulate " + p.rail + " voltage");
    const output = node("output", p.voltage + " V");
    const input = node("input", "");
    Object.assign(input, {
      type: "range",
      min: p.voltage,
      max: p.high,
      step: "any",
      value: p.voltage,
    });
    input.oninput = () => {
      overrides.set(p.ref, +input.value);
      output.textContent = fmt(+input.value) + " V";
      draw();
    };
    label.append(output, input);
    voltage.append(label);
  }
  if (loads.length) control();
  else draw();
}
export function importer(state, openForm, loadExample = false) {
  openForm(
    "Import board",
    `
 <p>Upload a CSV, extract components from a KiCad file or label a board photo manually. Review the draft before applying. Missing electrical data holds approval.</p>
 <div class="line"><button id="sample" type="button">Use battery example</button><button type="button" id="template">Download field template</button></div>
 <label>Board file · CSV, KiCad or photo<input type="file" id="file" accept=".csv,.kicad_sch,.kicad_pcb,.net,.png,.jpg,.jpeg,.webp"></label><div id="extraction" aria-live="polite"></div>
 <label>Candidate BOM · CSV<textarea id="csv" spellcheck="false"></textarea></label>
 <button id="mapColumns" type="button">Map CSV columns</button><div id="mapper"></div>
 <label>Placement · optional KiCad .pos or centroid CSV<input id="pos" type="file" accept=".pos,.csv,.cpl"></label>
 <label class="reuse"><input id="reuse" type="checkbox">Reuse current rail assignments and load profiles by reference</label>
 <details id="extras"><summary>Engineering sheet and Rev A baseline</summary>
 <p>Optional engineering CSV with matching references. Conflicts stop the import. Supply a full annotated baseline to replace the existing Rev A.</p>
 <p>Use source for a supply, converter for a regulator, load for a consumer, series for extra path loss and passive for mass only. Enter efficiency as a percentage. See the example for units.</p><label>Engineering sheet<input type="file" id="anno" accept=".csv"></label>
 <label>KiCad netlist · optional .net for pin connectivity<input type="file" id="net" accept=".net"></label>
 <label class="reuse"><input type="checkbox" id="bindPins">Apply unambiguous power pin names to assigned roles after review</label>
 <label>Rev A baseline<input type="file" id="baseFile" accept=".csv"></label></details>
 <small id="importStatus"></small>`,
    "Apply revision",
    () => {
      if ($("csv").readOnly)
        throw Error("Finish tagging the photo before applying.");
      const raw = $("csv").value;
      const merged = annotations ? merge(raw, annotations) : raw;
      let csv = $("reuse").checked ? carry(merged, state.bom) : merged;
      const evidence = net || boardNet;
      if (evidence && $("bindPins").checked) csv = bind(csv, evidence);
      return {
        type: "save",
        csv,
        base,
        contacts: evidence ? contacts(evidence) : csv === state.bom && !$("file").files.length ? state.contacts || [] : [],
        positions: pos ?? (csv === state.bom ? state.positions : ""),
      };
    },
  );
  let net = "", boardNet = "",
    pos,
    annotations = "",
    base = state.base;
  const status = () => {
    $("importStatus").textContent =
      (base === state.base ? "Existing Rev A" : "New Rev A") +
      (annotations ? " · Engineering sheet attached" : "");
  };
  $("mapColumns").onclick = () => {
    try {
      wizard();
    } catch (e) {
      $("error").textContent = e.message;
    }
  };
  $("csv").value = state.bom;
  $("template").onclick = () => {
    try {
      download(read($("csv").value), "Prism-fields");
    } catch (e) {
      $("error").textContent = e.message;
    }
  };
  $("sample").onclick = () => {
    $("csv").readOnly = false;
    $("extraction").replaceChildren();
    $("file").value = "";
    $("csv").value = example;
    net = boardNet = "";
    $("bindPins").checked = false;
    $("net").value = "";
    pos = samplePos;
    $("pos").value = "";
    $("reuse").checked = false;
    $("mapper").replaceChildren();
    base = example.replace("6,8.4,1300", "6,8.4,1800");
    annotations = "";
    $("anno").value = "";
    $("baseFile").value = "";
    status();
    $("importStatus").textContent =
      "Example · Rev A limit 1,800 mA → Rev B limit 1,300 mA";
  };
  for (const id of ["file", "anno", "baseFile", "pos", "net"])
    $(id).onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) {
        if (id === "net") net = "";
        if (id === "file") boardNet = "";
        return;
      }
      const host = $("extraction");
      $("error").textContent = "";
      if (id === "net") net = "";
      if (id === "file") {
        boardNet = "";
        $("mapper").replaceChildren();
        host.replaceChildren();
        $("csv").value = "";
        $("csv").readOnly = false;
        if (!$("pos").files.length) pos = undefined;
      }
      $("submit").disabled = true;
      try {
        const native =
          id === "file" && /\.(kicad_sch|kicad_pcb|net)$/i.test(f.name);
        const photo = id === "file" && /\.(png|jpg|jpeg|webp)$/i.test(f.name);
        if (
          f.size >
          (native || photo
            ? 8000000
            : id === "net"
              ? 3000000
              : id === "pos"
                ? 120000
                : 80000)
        )
          throw Error("File too large.");
        if (photo) {
          await photoDraft(f, host, $("csv"));
          return;
        }
        const csv = await f.text();
        if (!host.isConnected || e.target.files[0] !== f) return;
        if (native) {
          const draft = extract(csv);
          if (/\.net$/i.test(f.name) && /\(nets\s/.test(csv)) boardNet = csv;
          $("csv").value = draft.csv;
          if (draft.pos) {
            pos = draft.pos;
            $("pos").value = "";
          }
          host.textContent =
            draft.count +
            (draft.count === 1 ? " component" : " components") +
            " extracted · " +
            draft.excluded +
            " excluded" +
            (draft.pos ? " · PCB positions attached (Y-up)" : "") +
            ". Verify fields and assign rail roles before release.";
          status();
          return;
        }
        if (id === "net") net = csv;
        if (id === "pos") pos = csv;
        if (id === "file") {
          $("csv").value = csv;
          if (pos === samplePos) pos = undefined;
        }
        if (id === "anno") annotations = csv;
        if (id === "baseFile") base = csv;
        status();
      } catch (error) {
        $("error").textContent = error.message;
      } finally {
        if (host.isConnected) $("submit").disabled = false;
      }
    };
  if (loadExample) $("sample").click();
  else status();
}
