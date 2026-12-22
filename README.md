# Prism 0.7 · PCB change review

[Acceptance checklist and two-person demo](TEST-AND-DEMO.md)

## Engineering tools

- **Power → Compare fixes** compares signed headroom across design options. Choose a load or all loads and enter a change from −100% to +200%. This separate scenario starts from the saved BOM. The U1 sample keeps its specified loss fixed. A zero margin has no reserve. Validate real replacements against datasheets.
- **Custom circuit** opens a draft. Drop a new converter or load onto a supply or drag an existing load onto a different source. Select a block to edit its fields. For keyboard or touch input use the add buttons and enter matching rail names. The diagram arranges the blocks automatically.
- **Engineering evidence → Download PDF** generates a local report from the current board. It includes review notes and reviewer identifiers. Review it before sharing. Unsupported font characters appear as Unicode code points.
- **Prism PCB Reviewer** accepts an issue key with optional loadRef and loadChangePct. For example, “Simulate U3 at +20% on PCB-1 and compare it with the saved current.” The action reads the issue as the caller. It cannot save a simulation or grant approval.

## Start here

Use the top bar to start a custom circuit, load the dual battery example or import a BOM. These actions change the current board when you apply them. Use separate Jira issues for separate boards.

Overview shows saved margins. Select a component to open Power. Simulations reset when you leave Power. PCB shows placements when supplied. BOM compares the parts, Reviews records sign-offs, History exports audit events, and Engineering evidence explains saved checks. Project settings includes examples and preferences. The sidebar and appearance controls remember your choices on this device when browser storage is available.

For a fresh issue, try **Dual battery**. Compare B against the baseline, check the failing supply margin, then try C and verify all affected disciplines. This replaces the current board and budgets. Read [example assumptions](examples/dual-battery-pdb/README.md) and [team release steps](CODEGEIST.md).

Prism checks each user's Jira access. A subtask without its own saved design offers a link to the visible parent. Existing child designs remain independent. If Jira shows only grey placeholders, inspect failed frame requests in the browser Network panel. Starting Prism means the HTML arrived. Opening Prism means JavaScript started. Initial reads time out after nine seconds and offer Retry. Check Forge logs for the board read start and completed access checks. Avoid sharing tokens, headers or full network captures.


Run `npm ci`, `npm test`, then `npm run build` with Node 22 or 24. Open dist/index.html locally or run `python3 -m http.server 3000 --directory dist`. With the server running, `python test/browser.py` uses Playwright and /usr/bin/chromium. Set FIREFOX=1 to exercise Playwright Firefox.

### A reproducible walkthrough

1. Choose Project settings → Multi-rail demo and apply the revision. Inspect the 6–8.4 V battery feeding two converters. Rev B lowers the supply limit from 1,800 to 1,300 mA. At 6 V, simultaneous peak demand is 1,444.44 mA.
2. Select M1, reduce steady demand and watch VR1 temperature drop. Switch to Coincident peak and change demand. Its steady thermal estimate stays put. The simulator never signs or modifies the saved design.
3. Open PCB layout. Select a part or side. Distances are between centroids in the XY plane and the example is illustrative.
4. Edit rails & limits to change design assumptions. A saved change clears final approval. Complete affected reviews with evidence, approve only when checks permit and export the review. Reset demo returns to the legacy U1 example.
5. Custom circuit opens an editable source, converter and load. Link by matching the input rail to its driver. Click an entry in the route preview to change it. A new design replaces the current candidate, keeping the comparison baseline. Use the importer to provide your own baseline.

### Finding the energy flowchart

Select **Dual battery → Load candidate → View energy flow** or use **Power** in the sidebar. Follow the paths from the active source through converters to the loads. Path thickness represents input power. Series parts appear as loss branches. Select a consumer to change its steady or peak current. The single-regulator demo shows current only because the BOM does not include voltage. Narrow screens show the branches vertically.

### Importing a real board

- **Import BOM → Board file** accepts a single-sheet KiCad schematic (.kicad_sch), board (.kicad_pcb) or exported S-expression netlist (.net). Review the extracted CSV before applying. Basic fields include reference, value, MPN, footprint and named Prism custom properties. Hidden library definitions, power symbols with # references, explicit DNP and excluded components are skipped. Use an annotated, flattened netlist or CSV for hierarchical designs. Native input is limited to 8 MB and the generated CSV must fit the project limit.
- **PCB layout** uses each import's coordinates, with an estimated boundary when no supported outline exists. CSV symbols illustrate package families. Dashed power links group consumers and series elements by rail driver. They do not establish physical wiring, switch order or copper routing. Click a shared centre to cycle parts. Use the side filter, hide labels or zoom for dense layouts.
- Reimport a KiCad board to retain supported Edge.Cuts lines, rectangles, polygons, circles and three-point arcs, front/back straight copper segments, vias and simplified pads. The preview omits zones, inner-layer routing and other unsupported primitives. Imports above 120,000 characters of combined preview and centroid data fall back to placements with a warning. Use KiCad for clearance, routing and manufacturing checks.
- PCB footprints supply placement coordinates in millimetres. Prism flips the KiCad board Y axis so positive Y points up. Check side and orientation before use. Electrical roles, ratings, load profiles and connectivity require review. Open **Power → Edit rails & limits** to complete them.
- **Photo tagging** accepts a PNG, JPEG or WebP up to 8 MB. Click a component on the image, enter its reference plus a value or MPN and choose **Add part**. Select **Finish tagging** to review the draft CSV. The photo and markers stay local and temporary. This is manual identification. No ratings, scale or physical coordinates are inferred.


- Load a raw CSV and select Map CSV columns. Choose the reference field and other destinations, then Use mapped columns. Comma, tab, semicolon and pipe delimiters are recognized. Export Excel to CSV first.
- Add optional KiCad ASCII .pos or centroid CSV with Ref, PosX, PosY, Rot, Side. Column aliases include Designator, Mid X, Mid Y, Rotation and Layer. Coordinates default to mm. KiCad inch headers and explicit mm, in or mil suffixes are supported. Both sides use a top-view coordinate system. No outline or copper geometry is inferred. Up to 1,500 placements and 120 kB per placement import.
- For a netlist, assign roles first via BOM fields or an engineering sheet. Add a KiCad S-expression .net export with named pin functions. The helper associates single VIN/VDD/VCC/VBAT/IN or VOUT/OUT nets according to role, detects conflicts and leaves ambiguous nets for manual review. Confirm the results against the design. It cannot discover load profiles from connectivity or interpret arbitrary switches, multi-output devices or ODB++ or IPC-2581 files.
- Enable reuse on a new import to carry role, rail, voltage and current profiles by reference. Device specifications carry over only when nonempty MPN and footprint match. Recheck references after reannotation. Project budgets persist in the current local browser or Forge issue. Placement must be supplied again on replacement BOMs. One active board per issue or browser origin.
- For a MOSFET, see examples/resistive.csv. Rds_on_mOhm replaces both fixed loss columns. Prism approximates full-rail conduction loss with I²R using downstream current before series dissipation. This first-order estimate assumes small voltage drop and no switching losses. Never double count device losses. Thermal estimates use steady dissipation and user-provided thermal resistance. Fixed series watts remain fixed in the simulator. The old U1 demo has no efficiency data, so its supplied losses remain static.

### Git and distributor tools

The included .github/workflows/prism.yml runs the build and tests for pushes and pull requests. Add hardware/bom.csv to run the board check and write the GitHub job summary. Optional files alongside it are base.csv, engineering.csv, constraints.json, board.net and board.pos. Run `npm run check -- examples/ci` locally. The job consumes committed exports. It does not run KiBot, upload designs to Jira or post PR comments. Passing numerical checks does not grant design approval.

An optional local command `node scripts/mouser.cjs examples/eda.csv` requires MOUSER_API_KEY in the environment. Run only for part numbers you are authorized to share with Mouser. It sends up to 50 unique MPNs to the distributor, reports exact matches with available attributes, prices, stock and lifecycle data as JSON and leaves ambiguous results unresolved. No token is needed for ordinary imports. Never commit keys. Always verify ratings with manufacturer data. The live API was not exercised.

## Engineering BOM and EDA imports

Use **Project settings → Multi-rail demo → Apply revision** to compare a battery current limit of 1,800 mA in Rev A with 1,300 mA in Rev B. Select any rail to inspect its loads and calculated losses. The voltage slider changes the inspection only. Saved checks always use the minimum battery voltage.

The same Rev B design is in examples/battery.csv. For the two-file workflow, import examples/eda.csv and attach examples/engineering.csv under **Engineering sheet and Rev A baseline**. Set a complete Rev A CSV there if needed. Without one, the current baseline remains in use. Use Reset demo to return to the legacy example.

### Import contract

Use comma-separated UTF-8 data, a header row, decimal points and one unit per column. The 20,000-character limit applies to inputs and merged revisions. Native imports are converted to CSV before validation. It accepts Reference, References, RefDes, Designator or Designators. Quote grouped designators such as "R1, R2". Qty must match the count. Export individual references instead of ranges. Unknown columns are dropped. Pre-filter DNP rows.

Start with an EDA export, download the field template, add engineering values and reuse the resulting sheet across revisions. Matching uses reference designators. Include MPN, footprint and value in the sheet to detect accidental reuse. Conflicting populated fields and orphaned sheet references fail the import. Missing values remain unknown. The input can also contain all fields directly as schematic custom fields.

| Role | Required fields in addition to Reference, Role, MPN or Value and Mass_g |
| --- | --- |
| source | Rail, Voltage_V (minimum), Limit_mA. MaxVoltage_V optional |
| converter | Rail (output), InputRail, Voltage_V (output), Limit_mA (output), Efficiency_pct (e.g. 90), Theta_C_W |
| load | Rail, Steady_mA, Peak_mA |
| series | Rail, Loss_W and PeakLoss_W as additional dissipated watts |
| passive | Mass only, without a rail or current |

Use separate rails for parallel branches with a common upstream source. Only one driver per named rail is supported. Each converter names a single input. Do not count inductor or diode loss twice if already included in efficiency. Supply one row for each actual physical component. Model external series losses on the rail that supplies them.

### Calculation boundaries

Each rail sums direct load currents and adds the watts required by child converters and series losses divided by rail voltage. Each converter requires output power divided by efficiency. Steady dissipation equals steady input power minus steady output power. Junction estimate defaults to 25 °C ambient and the supplied thermal resistance. Default limits are 125 °C and 100 g of listed components.

All peaks coincide. Use a peak envelope and current limit appropriate to the same interval. This is not time-domain simulation. The model assumes constant efficiency, ideal fixed output voltages, direct constant-current loads and specified series dissipation. It omits voltage drop, quiescent current, dropout, transient dynamics, thermal coupling and parallel current sharing. Verify these separately. Unknown topology or incomplete engineering values prevent final approval.

The earlier U1-only schema stays available for legacy files. Its load field is a single simultaneous demand and its thermal calculation uses supplied loss. Convert to the extended schema to distinguish steady and peak operation.

## Forge development
The static directory is the Forge Custom UI bundle. The manifest contains the team’s existing app ID. Preserve it for team deployments. Independent forks need their own registration. With a logged-in Forge CLI, run forge lint, forge deploy -e development and forge install -e development on a Jira test site. Open Prism from the issue actions. Rebuild before deploying changes.

The resolver stores a shared record per issue in Forge KVS. It checks Jira permissions and uses version checks and a short per-issue lock to reduce conflicting edits. History retains the latest 30 events plus older sign-offs still in force. History → Export audit log includes those sign-offs. If legacy events have already expired, Prism shows any surviving reviewer notes separately. This is a bounded record, not a permanent audit archive. Any issue editor can sign off. This prototype does not enforce independent approval or certify board safety.

## Release review

Use **Explain checks** to inspect calculation inputs and **Compare revisions** to review changes against the baseline. **Review tasks** downloads drafts in standalone mode. On Jira, select tasks and confirm creation with an account allowed to create subtasks.

A Jira admin must add **Prism release approval** to a test workflow transition and publish that workflow. The validator requires a saved board, complete passing checks, completed Prism reviews and approval of the current design. Closing a Jira subtask alone does not sign off the review. Apply the validator only to issues that require a board.

The Rovo agent, skill and MCP module use the same read-only audit action. Linked issue keys come from Jira REST. Live installation, permissions and module availability still need verification on the target site.

## Change impact and Rovo
The impact panel compares BOM fields to the demo baseline. U1 changes can trigger electrical, mechanical and thermal verification. Changes to other U-numbered part numbers also prompt a firmware check. These are configurable heuristics in src/impact.js. They do not establish actual firmware or layout compatibility. Reviewers record notes before sign-off. Only checks with unchanged inputs carry over. Export review saves a plain-text summary for the current revision.

The read-only Prism PCB Reviewer uses prism-audit to resolve the Jira key as the current user and fetch saved checks. After deploying, save a revision in a test issue before asking Rovo to review it. Validate access with two Jira users with different issue permissions. The unit suite uses simulated Jira and KVS responses. The team previously demonstrated Rovo on v0.6. Retest after deployment.
