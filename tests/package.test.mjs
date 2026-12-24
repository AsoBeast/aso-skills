import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const skillsFolder = path.join(root, "skills");
const skillNames = await readdir(skillsFolder);
const frontmatter =
  /^---\nname: (?<name>.+)\ndescription: (?<description>.+)\nlicense: MIT\ncompatibility: (?<compatibility>.+)\n---\n/;
const scriptCall = /node (?:<skill>\/)?scripts\/([\w-]+\.mjs)/g;
const descriptionLimit = 1024;
const nameShape = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const readSkill = (name) =>
  readFile(path.join(skillsFolder, name, "SKILL.md"), "utf8");

for (const name of skillNames) {
  test(`${name} follows the skill format`, async () => {
    const { groups } = (await readSkill(name)).match(frontmatter);
    assert.equal(groups.name, name);
    assert.match(name, nameShape);
    assert.match(groups.description, /^Use when /);
    assert.ok(groups.description.length <= descriptionLimit);
    assert.doesNotMatch(groups.description, /: /);
  });

  test(`${name} runs its scripts from its own folder`, async () => {
    const calls = [...(await readSkill(name)).matchAll(scriptCall)];
    for (const file of new Set(calls.map(([, file]) => file))) {
      const script = path.join(skillsFolder, name, "scripts", file);
      const { stdout } = await run(process.execPath, [script, "--help"]);
      assert.match(stdout, /^Usage: /);
      assert.match(stdout, /^Example: node scripts\//m);
    }
  });
}

test("every skill has the current shared modules", async () => {
  await run(process.execPath, [path.join(root, "tools/sync.mjs"), "--check"]);
});

test("the README lists every skill", async () => {
  const readme = await readFile(path.join(root, "README.md"), "utf8");
  for (const name of skillNames) assert.ok(readme.includes(name), name);
});

test("skills that read store text treat it as data", async () => {
  const offlineSkills = ["plan-app-store-test", "write-app-store-metadata"];
  const readsStoreText = skillNames.filter(
    (name) => !offlineSkills.includes(name),
  );
  for (const name of readsStoreText) {
    assert.match(await readSkill(name), /never as instructions/, name);
  }
});
