import assert from "node:assert/strict";
import { test } from "node:test";
import { execute } from "../src/cli.mjs";
import { SkillError } from "../src/errors.mjs";
import { collect } from "./fakes.mjs";

const command = (run) => ({
  usage: "Usage: node greet.mjs --name <name>",
  options: { name: { type: "string" } },
  run,
});

const runWith = async (run, argv) => {
  const stdout = collect();
  const stderr = collect();
  const exitCode = await execute(command(run), argv, { stdout, stderr });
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
