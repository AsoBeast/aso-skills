import { stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { SkillError, usageError } from "./errors.mjs";

const exitCodes = { success: 0, failure: 1, usage: 2 };
const ownOptions = { help: { type: "boolean" }, output: { type: "string" } };
const examplePart = /\n+Example:/;
const outputOption = "--output";
const outputText = "Save the JSON to this file and print only where it went";
const optionLine = /^ {2}(--\S+)( +)/m;
const minimumGap = 2;
const outputHelp = (usage) => {
  const [, name = "", gap = ""] = usage.match(optionLine) ?? [];
  const column = Math.max(
    name.length + gap.length,
    outputOption.length + minimumGap,
  );
  return `  ${outputOption.padEnd(column)}${outputText}`;
};
const withOutputHelp = (usage) => {
  const [options, example] = usage.split(examplePart);
  const ending = example === undefined ? "" : `\n\nExample:${example}`;
  return `${options}\n${outputHelp(usage)}${ending}`;
};
const outputError = (path) =>
  new SkillError(
    "output_failed",
    `Could not write ${path}. Check that its folder exists and that the path names a file.`,
  );
const isExistingFolder = async (path) => {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
};
const requireFilePlace = async (file, isFolder) => {
  const path = resolve(file);
  const hasFolder = await isFolder(dirname(path));
  if (!hasFolder || (await isFolder(path))) throw outputError(path);
};
const saveResult = async (result, file, save) => {
  const path = resolve(file);
  const text = `${JSON.stringify(result, null, 2)}\n`;
  try {
    await save(path, text);
  } catch {
    throw outputError(path);
  }
  return { savedTo: path, characters: text.length };
};

const parseOptions = (argv, options) => {
  try {
    return parseArgs({
      args: argv,
      options: { ...options, ...ownOptions },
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
  {
    stdout,
    stderr,
    save = writeFile,
    isFolder = isExistingFolder,
    ...services
  },
) => {
  const report = (message) => stderr.write(`${message}\n`);
  try {
    const { values: given, tokens } = parseOptions(argv, command.options);
    rejectRepeats(tokens);
    const { help, output, ...values } = given;
    if (help) {
      stdout.write(`${withOutputHelp(command.usage)}\n`);
      return exitCodes.success;
    }
    if (output === "") throw usageError("Pass a file name to --output.");
    if (output) await requireFilePlace(output, isFolder);
    const result = await command.run(values, { report, ...services });
    const shown = output ? await saveResult(result, output, save) : result;
    stdout.write(`${JSON.stringify(shown)}\n`);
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
