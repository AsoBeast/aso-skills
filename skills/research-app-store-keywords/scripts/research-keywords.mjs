import { createAppleClient } from "./lib/apple.mjs";
import { runCommand } from "./lib/cli.mjs";
import { researchCommand } from "./research.mjs";

await runCommand(researchCommand, { client: createAppleClient() });
