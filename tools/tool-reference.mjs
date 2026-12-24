const toolRow = /^\| `(?<name>[a-z_]+)` \|(?<cells>.+)\|$/;
const cellBorder = /(?<!\\)\|/;
const parameter = /`(?<name>\w+)`(?<required> \(required\))?/g;

const cellsOf = (row) => row.split(cellBorder).map((cell) => cell.trim());

function toolFrom(cells, columns) {
  const parameters = [
    ...cells[columns.indexOf("Parameters")].matchAll(parameter),
  ].map(({ groups }) => groups);
  const namesOf = (isRequired) =>
    parameters
      .filter(({ required }) => Boolean(required) === isRequired)
      .map(({ name }) => name);
  return {
    required: namesOf(true),
    optional: namesOf(false),
    writes: columns.includes("Does"),
  };
}

export function parseToolReference(markdown) {
  const tools = {};
  let columns = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (line.startsWith("| Tool |")) columns = cellsOf(line).slice(2, -1);
    const row = line.match(toolRow)?.groups;
    if (!row) continue;
    const cells = cellsOf(row.cells);
    if (cells.length !== columns.length || !columns.includes("Parameters")) {
      throw new Error(`Unexpected columns for ${row.name}`);
    }
    tools[row.name] = toolFrom(cells, columns);
  }
  if (Object.keys(tools).length === 0) throw new Error("No tools found");
  return tools;
}
