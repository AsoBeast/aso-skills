import { auditCommand } from "./audit.mjs";
import { createAppleClient } from "./lib/apple.mjs";
import { runCommand } from "./lib/cli.mjs";

await runCommand(auditCommand, { client: createAppleClient() });
