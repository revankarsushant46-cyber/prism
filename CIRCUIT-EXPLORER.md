# Circuit Explorer

## Run the standalone workspace

Use Node.js 22. Run `npm ci`, `npm test` and `npm run build` in the repository root. Open `dist/index.html` in a modern browser. To use a consistent storage origin, serve only the output directory with `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:8080/#explorer. No Jira account or Forge credentials are needed.

## Review a board

1. Select **Import BOM**. Start with a CSV containing Reference and Value. For pin membership, expand the engineering sheet options and attach a matching KiCad S-expression .net export. Check the revision and designators first.
2. Open **Circuit Explorer**. Components groups display hints from roles and part names. Toggle a family to fold or expand it. Search by reference or part number. A group or symbol is never an electrical constraint.
3. In **Power distribution**, select a card to trace its supply path and descendants. Collapse a supply to hide downstream parts. Use the steady and peak control to inspect the existing solver outputs. Animation indicates positive modeled current on a highlighted path. Its speed has no physical meaning.
4. **Connectivity** shows a net and its member components. Select the net to see the actual pin identifiers. A common net does not establish power direction. Use PCB inspection for physical geometry.
5. Drag the background to pan, scroll on touch devices or hold Ctrl or Command while using the wheel to zoom. Focus the canvas and use +, − or 0 to fit. Use 1:1 to restore the native text size. Project settings stores opening defaults in this browser.

## Evidence and revisions

- **Declared** comes from a board rail assignment, including any explicitly applied pin-name mapping. Legacy single-regulator inputs follow the existing U1 convention.
- **Inferred** is a suggestion from compatible pin labels with a unique output candidate. It is excluded from calculations until assigned. Check the datasheet, revision and intended voltage.
- **Confirmed** records a manual supply selection. Choose the actual source in the inspector, then confirm and save. This changes the modeled rail or input, creates a revision and clears final approval. The imported netlist is unchanged.
- **Verified** means the pin appears on that net in the supplied export. This does not validate the file against a manufactured board.
- **Unknown** means evidence is missing. Use the rail editor for missing operating data. A photo, placement file or unannotated BOM alone cannot establish wiring.

When importing a related revision, opt into reuse only after checking reference designators. Provide the current netlist again. Confirmation requires matching endpoints, roles, part numbers, values, footprints, supply and unchanged contact evidence. Changes require reconfirmation. Editing part identity drops inherited contacts for that reference. An intentionally supplied new netlist replaces previous evidence.

## Limits and checks

The existing solver requires unique rail drivers and rejects cyclic or missing drivers. The graph is a logical review aid. It does not route PCB traces, verify signal integrity or replace electrical rules checks. A CSV is limited to 20,000 characters and the normalized contact list to 48,000 serialized characters. Split large designs by sheet if needed.

The browser regression runs in GitHub Actions. Locally, set CHROME_BIN to your Chrome executable if google-chrome is unavailable. Review [privacy and storage](PRIVACY.md) before using confidential data.
