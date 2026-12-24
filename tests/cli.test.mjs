import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { execute } from "../src/cli.mjs";
import { SkillError } from "../src/errors.mjs";
import { collect } from "./fakes.mjs";

const command = (run) => ({
  usage: "Usage: node greet.mjs --name <name>",
  options: { name: { type: "string" } },
  run,
});

const runWith = async (run, argv, services = {}) => {
  const stdout = collect();
  const stderr = collect();
  const exitCode = await execute(command(run), argv, {
    stdout,
    stderr,
    ...services,
  });
  return { exitCode, stdout: stdout.text(), stderr: stderr.text() };
};

test("prints the result as JSON", async () => {
  const result = await runWith(
    ({ name }) => ({ hello: name }),
    ["--name", "Ada"],
  );
  assert.equal(result.exitCode, 0);
  assert.deepEqual(JSON.parse(result.stdout), { hello: "Ada" });
  assert.equal(result.stderr, "");
});

test("prints the usage for --help without running", async () => {
  const result = await runWith(() => assert.fail(), ["--help"]);
  assert.equal(result.exitCode, 0);
  assert.match(result.stdout, /^Usage: /);
  assert.match(result.stdout, /--output/);
});

test("lists --output before the example in the usage", async () => {
  const stdout = collect();
  const usage =
    "Usage: node greet.mjs\n  --greeting  Words\n  --name      Who\n\nExample: node greet.mjs";
  await execute({ usage, options: {}, run: () => ({}) }, ["--help"], {
    stdout,
    stderr: collect(),
  });
  assert.match(
    stdout.text(),
    /Who\n {2}--output {4}Save .*\n\nExample: node greet\.mjs\n$/,
  );
});

test("keeps a gap after --output when the other options are shorter", async () => {
  const stdout = collect();
  const usage = "Usage: node greet.mjs\n  --to  Who";
  await execute({ usage, options: {}, run: () => ({}) }, ["--help"], {
    stdout,
    stderr: collect(),
  });
  assert.match(stdout.text(), /Who\n {2}--output {2}Save .*\n$/);
});

test("saves a long result to a file and prints only where it went", async () => {
  const saved = [];
  const save = async (path, text) => saved.push({ path, text });
  const result = await runWith(
    ({ name }) => ({ hello: name, list: [1, 2] }),
    ["--name", "Ada", "--output", "result.json"],
    { save },
  );
  const [{ path, text }] = saved;
  assert.equal(result.exitCode, 0);
  assert.deepEqual(JSON.parse(text), { hello: "Ada", list: [1, 2] });
  assert.ok(text.split("\n").length > 4);
  assert.equal(path, resolve("result.json"));
  assert.deepEqual(JSON.parse(result.stdout), {
    savedTo: path,
    characters: text.length,
  });
});

test("saves nothing when the command fails", async () => {
  const saved = [];
  const result = await runWith(
    () => {
      throw new SkillError("rate_limited", "Wait a minute.");
    },
    ["--output", "result.json"],
    { save: async (path) => saved.push(path) },
  );
  assert.equal(result.exitCode, 1);
  assert.deepEqual(saved, []);
});

test("reports a file it could not write", async () => {
  const result = await runWith(() => ({}), ["--output", "result.json"], {
    save: async () => {
      throw new Error("EACCES");
    },
  });
  assert.equal(result.exitCode, 1);
  assert.equal(JSON.parse(result.stderr).error.code, "output_failed");
  assert.equal(result.stdout, "");
});

test("stops before the work when the folder of the output file is missing", async () => {
  const asked = [];
  const result = await runWith(
    () => assert.fail("ran the command"),
    ["--output", "missing/result.json"],
    {
      isFolder: async (path) => {
        asked.push(path);
        return false;
      },
    },
  );
  assert.deepEqual(asked, [resolve("missing")]);
  assert.equal(result.exitCode, 1);
  assert.equal(JSON.parse(result.stderr).error.code, "output_failed");
});

test("stops before the work when --output names a folder", async () => {
  const result = await runWith(
    () => assert.fail("ran the command"),
    ["--output", "reports"],
    { isFolder: async () => true },
  );
  assert.equal(result.exitCode, 1);
  assert.equal(JSON.parse(result.stderr).error.code, "output_failed");
});

test("asks for a file name when --output is empty", async () => {
  const result = await runWith(
    () => assert.fail("ran the command"),
    ["--output", ""],
  );
  assert.equal(result.exitCode, 2);
  assert.match(JSON.parse(result.stderr).error.message, /file name/);
});

test("does not pass its own options on to the command", async () => {
  const seen = [];
  await runWith(
    (values) => seen.push(...Object.keys(values)),
    ["--name", "Ada", "--output", "result.json"],
    { save: async () => {} },
  );
  assert.deepEqual(seen, ["name"]);
});

test("exits with 2 for unknown options, stray words and usage errors", async () => {
  const usageFailure = () => {
    throw new SkillError("usage", "Pass --name.");
  };
  for (const [run, argv] of [
    [() => ({}), ["--nope"]],
    [() => ({}), ["stray"]],
    [() => ({}), ["--name"]],
    [() => ({}), ["--name", "Ada", "--name=Eve"]],
    [usageFailure, []],
  ]) {
    const result = await runWith(run, argv);
    assert.equal(result.exitCode, 2);
    assert.equal(JSON.parse(result.stderr).error.code, "usage");
    assert.equal(result.stdout, "");
  }
});

test("exits with 1 and a code for a known failure", async () => {
  const result = await runWith(() => {
    throw new SkillError("rate_limited", "Wait a minute.");
  }, []);
  assert.equal(result.exitCode, 1);
  assert.deepEqual(JSON.parse(result.stderr).error, {
    code: "rate_limited",
    message: "Wait a minute.",
  });
});

test("does not hide a programming error", async () => {
  await assert.rejects(
    runWith(() => {
      throw new TypeError("bug");
    }, []),
    TypeError,
  );
});

test("prints one line, so an assistant reads fewer characters", async () => {
  const { stdout } = await runWith(() => ({ list: [1, 2] }), []);
  assert.equal(stdout, '{"list":[1,2]}\n');
});
