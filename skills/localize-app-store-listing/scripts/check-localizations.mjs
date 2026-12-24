import { createAppleClient } from "./lib/apple.mjs";
import { runCommand } from "./lib/cli.mjs";
import { localizationsCommand } from "./localizations.mjs";

await runCommand(localizationsCommand, { client: createAppleClient() });
