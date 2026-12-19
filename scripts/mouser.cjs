// Optional, explicit local command. No API token is included in the browser.
const fs = require("node:fs");
const { read } = require("../src/rails");
function extract(mpn, results) {
  const matches = results.filter(
    (p) => p.ManufacturerPartNumber?.toUpperCase() === mpn.toUpperCase(),
  );
  if (matches.length !== 1) return { mpn, status: "unresolved" };
  const p = matches[0];
  return {
    mpn,
    status: "matched",
    manufacturer: p.Manufacturer,
    availability: p.Availability,
    lifecycle: p.LifecycleStatus,
    prices: p.PriceBreaks,
    attributes: p.ProductAttributes,
    datasheet: p.DataSheetUrl,
  };
}
async function run() {
  const key = process.env.MOUSER_API_KEY;
  if (!key)
    throw Error(
      "Set MOUSER_API_KEY locally before using this optional command.",
    );
  const mpns = new Set(
    [...read(fs.readFileSync(process.argv[2], "utf8")).values()]
      .map((p) => p.mpn)
      .filter(Boolean),
  );
  if (mpns.size > 50)
    throw Error("Use at most 50 unique part numbers per request batch.");
  const parts = [];
  for (const mpn of mpns) {
    const r = await fetch(
      "https://api.mouser.com/api/v1/search/partnumber?apiKey=" +
        encodeURIComponent(key),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          SearchByPartRequest: {
            mouserPartNumber: mpn,
            partSearchOptions: "None",
          },
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!r.ok) throw Error("Mouser API returned HTTP " + r.status);
    const content = await r.json();
    if (content.Errors?.length) throw Error("Mouser rejected this query");
    parts.push(extract(mpn, content.SearchResults?.Parts || []));
  }
  console.log(
    JSON.stringify({ checked: new Date().toISOString(), parts }, null, 2),
  );
}
if (require.main === module)
  run().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { extract };
