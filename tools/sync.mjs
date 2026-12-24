import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const storeModules = [
  "apple.mjs",
  "cli.mjs",
  "errors.mjs",
  "keywords.mjs",
  "requests.mjs",
  "words.mjs",
];
const modulesBySkill = {
  "analyze-app-store-reviews": storeModules,
  "audit-app-store-listing": storeModules,
  "check-app-store-rankings": storeModules,
  "localize-app-store-listing": storeModules,
  "plan-app-store-test": ["cli.mjs", "errors.mjs"],
  "research-app-store-keywords": storeModules,
  "write-app-store-metadata": ["cli.mjs", "errors.mjs", "words.mjs"],
};
const isCheck = process.argv.includes("--check");

const readOrNull = (file) => readFile(file, "utf8").catch(() => null);

const outdatedCopies = [];
for (const [skill, modules] of Object.entries(modulesBySkill)) {
  const folder = path.join(root, "skills", skill, "scripts", "lib");
  await mkdir(folder, { recursive: true });
  const unexpected = (await readdir(folder)).filter(
    (file) => !modules.includes(file),
  );
  outdatedCopies.push(...unexpected.map((file) => path.join(folder, file)));
  for (const module of modules) {
    const source = await readFile(path.join(root, "src", module), "utf8");
    const copy = path.join(folder, module);
    if ((await readOrNull(copy)) === source) continue;
    if (isCheck) outdatedCopies.push(copy);
    else await writeFile(copy, source);
  }
}

if (outdatedCopies.length > 0) {
  const files = outdatedCopies.map((file) => path.relative(root, file));
  console.error(
    `These files do not match src/. Edit src/ and run npm run sync, and delete files no skill needs:\n${files.join("\n")}`,
  );
  process.exitCode = 1;
}
