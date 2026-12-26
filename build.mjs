import { build } from "esbuild";
import fs from "node:fs";
const html = fs.readFileSync("ui/index.html", "utf8"),
  css = ["style","explorer"].map(name=>fs.readFileSync("ui/"+name+".css","utf8")).join("\n");
for (const forge of [true, false]) {
  const result = await build({
    entryPoints: ["ui/app.js"],
    bundle: true,
    loader: { ".csv": "text", ".md": "text" },
    external: forge ? ["./report.js"] : [],
    write: false,
    minify: true,
    target: ["chrome96", "firefox96", "safari15.4"],
    define: { FORGE: String(forge) },
  });
  const js = result.outputFiles[0].text;
  fs.mkdirSync("static", { recursive: true });
  if (forge) {
    fs.copyFileSync("ui/prism.svg", "static/prism.svg");
    fs.writeFileSync("static/app.js", js);
    await build({
      entryPoints: ["ui/report.js"],
      bundle: true,
    loader: {".csv":"text"},
      format: "esm",
      minify: true,
      target: ["chrome96", "firefox96", "safari15.4"],
      outfile: "static/report.js",
    });
    const panel = html.replace(
      "<main>",
      `<section class="loadCard" id="prismBoot" role="status">
      <h2>Starting Prism</h2><p>Loading the dashboard…</p>
      <p>If this stays here, reload the Jira issue. If it persists, check whether the browser blocked app.js.</p>
      </section><main hidden>`,
    );
    if (!panel.includes('id="prismBoot"'))
      throw Error("Missing Forge startup panel");
    fs.writeFileSync("static/index.html", panel);
    fs.writeFileSync("static/style.css", css);
  } else {
    fs.mkdirSync("dist", { recursive: true });
    fs.writeFileSync(
      "dist/index.html",
      html
        .replace(
          'href="prism.svg"',
          () =>
            'href="data:image/svg+xml;base64,' +
            fs.readFileSync("ui/prism.svg", "base64") +
            '"',
        )
        .replace(
          /<link rel="stylesheet" href="style\.css"\s*\/?>/,
          () => "<style>" + css + "</style>",
        )
        .replace(
          '<script src="app.js"></script>',
          () =>
            "<script>" + js.replaceAll("</script", "<\\/script") + "</script>",
        ),
    );
  }
}

const output = fs.readFileSync("dist/index.html", "utf8");
if (
  !output.includes("<style>") ||
  !output.includes("<script>") ||
  output.includes('href="style.css"')
)
  throw Error("Incomplete standalone build");
