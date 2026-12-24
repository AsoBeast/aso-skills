import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";

const skillsFolder = new URL("../skills/", import.meta.url);
const tools = JSON.parse(
  await readFile(
    new URL("fixtures/asobeast-tools.json", import.meta.url),
    "utf8",
  ),
);
const mcpSkillNames = (await readdir(skillsFolder)).filter((name) =>
  name.includes("asobeast"),
);
const toolMention =
  /`(?<name>[a-z]+(?:_[a-z]+)+|portfolio)(?:\((?<call>[^`]*)\))?`/g;
const values = /\[[^\]]*\]|"[^"]*"/g;

const parameterNames = (call) =>
  call
    .replace(values, "")
    .split(",")
    .map((part) => part.split(":")[0].trim())
    .filter(Boolean);

for (const skillName of mcpSkillNames) {
  const skill = await readFile(
    new URL(`${skillName}/SKILL.md`, skillsFolder),
    "utf8",
  );
  const mentions = [...skill.matchAll(toolMention)].map(({ groups }) => groups);

  test(`${skillName} calls only tools AsoBeast has`, () => {
    assert.ok(mentions.length > 0);
    for (const { name } of mentions) assert.ok(name in tools, name);
  });

  test(`${skillName} passes parameters those tools accept`, () => {
    const calls = mentions.filter(({ call }) => call !== undefined);
    assert.ok(calls.length > 0);
    for (const { name, call } of calls) {
      const { required, optional } = tools[name];
      const given = parameterNames(call);
      const unknown = given.filter(
        (parameter) => ![...required, ...optional].includes(parameter),
      );
      const missing = required.filter(
        (parameter) => !given.includes(parameter),
      );
      assert.deepEqual(
        { unknown, missing },
        { unknown: [], missing: [] },
        name,
      );
    }
  });

  test(`${skillName} waits for a yes before it writes`, () => {
    if (mentions.some(({ name }) => tools[name].writes)) {
      assert.match(skill, /wait for a yes/);
    }
  });

  test(`${skillName} stops when AsoBeast is not connected`, () => {
    assert.match(skill, /^compatibility: Needs the AsoBeast MCP server\.$/m);
    assert.match(skill, /https:\/\/docs\.asobeast\.com\/mcp\/setup/);
  });
}
