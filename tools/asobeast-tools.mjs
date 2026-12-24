import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import prettier from "prettier";
import { parseToolReference } from "./tool-reference.mjs";

const referenceUrl =
  "https://raw.githubusercontent.com/AsoBeast/asobeast/main/docs/mcp/tools.mdx";
const snapshotFile = fileURLToPath(
  new URL("../tests/fixtures/asobeast-tools.json", import.meta.url),
);

const response = await fetch(referenceUrl);
if (!response.ok) {
  throw new Error(`${referenceUrl} answered ${response.status}`);
}
const tools = parseToolReference(await response.text());
const current = await prettier.format(JSON.stringify(tools), {
  parser: "json",
});

if (process.argv.includes("--check")) {
  if ((await readFile(snapshotFile, "utf8")) !== current) {
    console.error(
      "The AsoBeast tools changed. Run npm run sync:asobeast, then npm test to see which skills to update.",
    );
    process.exitCode = 1;
  }
} else {
  await writeFile(snapshotFile, current);
  console.log(`Updated ${path.basename(snapshotFile)}`);
}
