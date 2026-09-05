import { spawnSync } from "node:child_process";
import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { renderConverters } from "../site/render.ts";

const root = new URL("../", import.meta.url);
const output = new URL("_site/", root);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const result = spawnSync(
  "bun",
  [
    "build",
    "./site/app.ts",
    "--target=browser",
    "--format=esm",
    "--minify",
    "--outfile=_site/app.js",
  ],
  { cwd: fileURLToPath(root), stdio: "inherit" },
);
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
const { version } = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
const html = await readFile(new URL("site/index.html", root), "utf8");
await writeFile(
  new URL("index.html", output),
  html.replaceAll("__VERSION__", version).replace("__CONVERTERS__", renderConverters()),
);
await copyFile(new URL("site/style.css", root), new URL("style.css", output));
await cp(new URL("site/assets/", root), new URL("assets/", output), { recursive: true });
await writeFile(new URL(".nojekyll", output), "");
console.log(`Built oid64 ${version} playground in _site/`);
