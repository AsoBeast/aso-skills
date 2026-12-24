import { createAppleClient } from "./lib/apple.mjs";
import { runCommand } from "./lib/cli.mjs";
import { rankingsCommand } from "./rankings.mjs";

await runCommand(rankingsCommand, { client: createAppleClient() });
