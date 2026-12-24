import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, readdir, readFile } from "node:fs/promises";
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

test("the plugin files name the same plugin at the repository root", async () => {
  const readJson = async (file) =>
    JSON.parse(await readFile(path.join(root, ".claude-plugin", file), "utf8"));
  const marketplace = await readJson("marketplace.json");
  const plugin = await readJson("plugin.json");
  const [entry] = marketplace.plugins;
  assert.equal(marketplace.plugins.length, 1);
  assert.equal(entry.name, plugin.name);
  assert.equal(entry.source, "./");
  assert.match(marketplace.name, /^[a-z0-9][a-z0-9._-]*$/);
  assert.match(plugin.name, /^[a-z0-9][a-z0-9._-]*$/);
  assert.ok(marketplace.owner.name);
  assert.ok(plugin.author.name);
  assert.equal(plugin.version, undefined);
  assert.equal(entry.version, undefined);
});

test("the bug report form lists every skill", async () => {
  const form = await readFile(
    path.join(root, ".github/ISSUE_TEMPLATE/bug_report.yml"),
    "utf8",
  );
  for (const name of skillNames) assert.ok(form.includes(`- ${name}\n`), name);
});

test("every local link in the README points at a file", async () => {
  const readme = await readFile(path.join(root, "README.md"), "utf8");
  const targets = [...readme.matchAll(/\]\(([^)#\s]+)\)/g)]
    .map(([, target]) => target)
    .filter((target) => !/^[a-z]+:/.test(target));
  assert.ok(targets.length > skillNames.length);
  for (const target of targets) await access(path.join(root, target));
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
