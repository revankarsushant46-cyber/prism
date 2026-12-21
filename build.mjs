import { build } from "esbuild";
import fs from "node:fs";
const html = fs.readFileSync("ui/index.html", "utf8"),
  css = fs.readFileSync("ui/style.css", "utf8");
for (const forge of [true, false]) {
  const result = await build({
    entryPoints: ["ui/app.js"],
    bundle: true,
    loader: { ".csv": "text" },
    write: false,
    minify: true,
    target: ["chrome96", "firefox96", "safari15.4"],
    define: { FORGE: String(forge) },
  });
  const js = result.outputFiles[0].text;
  fs.mkdirSync("static", { recursive: true });
  if (forge) {
    fs.writeFileSync("static/app.js", js);
    fs.writeFileSync("static/index.html", html);
    fs.writeFileSync("static/style.css", css);
  } else {
    fs.mkdirSync("dist", { recursive: true });
    fs.writeFileSync(
      "dist/index.html",
      html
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
