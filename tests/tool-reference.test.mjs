import assert from "node:assert/strict";
import { test } from "node:test";
import { parseToolReference } from "../tools/tool-reference.mjs";

const readTable = `| Tool | Title | Returns | Parameters |
| --- | --- | --- | --- |
| \`list_apps\` | List apps | Every app, free \\| paid | None |
| \`get_app\` | Get app | One app by \`id\` | \`appId\` (required), \`country\` |`;
const writeTable = `| Tool | Title | Does | Parameters | Hints |
| --- | --- | --- | --- | --- |
| \`add_note\` | Add note | Adds a note | \`appId\` (required) | does not delete |`;

test("reads each tool with its parameters and whether it writes", () => {
  assert.deepEqual(parseToolReference(`${readTable}\n\n${writeTable}\n`), {
    list_apps: { required: [], optional: [], writes: false },
    get_app: { required: ["appId"], optional: ["country"], writes: false },
    add_note: { required: ["appId"], optional: [], writes: true },
  });
});

test("refuses a page it cannot read", () => {
  assert.throws(() => parseToolReference("# Moved"), /No tools found/);
  assert.throws(
    () => parseToolReference(readTable.replaceAll(" Parameters |", "")),
    /Unexpected columns for list_apps/,
  );
  assert.throws(
    () => parseToolReference(readTable.replace("free \\|", "free |")),
    /Unexpected columns for list_apps/,
  );
});
