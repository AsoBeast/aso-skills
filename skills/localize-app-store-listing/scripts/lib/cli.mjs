import { parseArgs } from "node:util";
import { usageError } from "./errors.mjs";

const exitCodes = { success: 0, failure: 1, usage: 2 };

const parseOptions = (argv, options) => {
  try {
    const help = { type: "boolean" };
    return parseArgs({
      args: argv,
      options: { ...options, help },
      tokens: true,
    });
  } catch (error) {
    throw usageError(error.message);
  }
};

const rejectRepeats = (tokens) => {
  const names = tokens.map(({ name }) => name);
  const repeated = names.find((name, index) => names.indexOf(name) !== index);
  if (repeated) throw usageError(`Pass --${repeated} only once.`);
};

export const execute = async (
  command,
  argv,
  { stdout, stderr, ...services },
) => {
  const report = (message) => stderr.write(`${message}\n`);
  try {
    const { values: given, tokens } = parseOptions(argv, command.options);
    rejectRepeats(tokens);
    const { help, ...values } = given;
    if (help) {
      stdout.write(`${command.usage}\n`);
      return exitCodes.success;
    }
    const result = await command.run(values, { report, ...services });
    stdout.write(`${JSON.stringify(result)}\n`);
    return exitCodes.success;
  } catch (error) {
    if (error.name !== "SkillError") throw error;
    const { code, message } = error;
    report(JSON.stringify({ error: { code, message } }));
    return code === "usage" ? exitCodes.usage : exitCodes.failure;
  }
};

export const runCommand = async (command, services) => {
  const { stdout, stderr } = process;
  process.exitCode = await execute(command, process.argv.slice(2), {
    stdout,
    stderr,
    ...services,
  });
};
