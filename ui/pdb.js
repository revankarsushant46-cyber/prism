import a from "../examples/dual-battery-pdb/rev-a-baseline.csv";
import b from "../examples/dual-battery-pdb/rev-b-overload.csv";
import c from "../examples/dual-battery-pdb/rev-c-fixed.csv";
import positions from "../examples/dual-battery-pdb/placement.csv";
import rules from "../examples/dual-battery-pdb/constraints.json";

export function exampleLabel(state) {
  if (state.base === a && [b, c].includes(state.bom))
    return state.bom === b ? "Dual battery · B vs A" : "Dual battery · C vs A";
  return "";
}
export function choosePdb(openForm) {
  openForm(
    "Dual battery power distribution",
    `
 <p>Compare one candidate against the same 3 A baseline. Both battery packs count toward mass. Only BT1 supplies the loads.</p>
 <label>Illustrative candidate<select id="pdbCandidate">
 <option value="b">B · Larger peak loads · 3 A pack</option>
 <option value="c">C · Same loads · 4.2 A pack</option>
 </select></label>
 <p>This replaces the board, baseline, placement and limits on this issue. Use a separate issue to keep an existing design.</p>
 <p>Example only · 250 g assembly · 25 °C ambient · 125 °C junction limit. No switching simulation.</p>`,
    "Load candidate",
    () => ({
      type: "save",
      base: a,
      csv: document.getElementById("pdbCandidate").value === "b" ? b : c,
      positions,
      rules,
    }),
  );
}
