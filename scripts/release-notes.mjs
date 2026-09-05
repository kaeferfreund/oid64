import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const changelog = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");
const heading = `## [${version}] - `;
const section = changelog.split("\n").findIndex((line) => line.startsWith(heading));
assert.ok(section >= 0, `Missing dated changelog entry for ${version}`);
const remaining = changelog.split("\n").slice(section + 1);
const next = remaining.findIndex((line) => line.startsWith("## "));
const body = remaining
  .slice(0, next < 0 ? undefined : next)
  .join("\n")
  .trim();
assert.ok(body.length > 0, `Empty release notes for ${version}`);
console.log(body);
