import { usageError } from "./lib/errors.mjs";
import { countChars } from "./lib/words.mjs";

const limits = {
  "promotional-text": 170,
  description: 4000,
  "whats-new": 4000,
  "event-name": 30,
  "event-short": 50,
  "event-long": 120,
};
const eventField = /^event-/;
const currencies =
  "USD|EUR|GBP|CHF|JPY|CNY|INR|CAD|AUD|BRL|MXN|PLN|CZK|SEK|NOK|DKK|zł|Kč|kr";
const price = new RegExp(
  [
    String.raw`\p{Sc}\s?\.?\d`,
    String.raw`\d\s?(?:[\p{Sc}円元원]|(?:${currencies}|dollars?|euros?)(?![\p{L}\p{N}]))`,
    String.raw`(?<![\p{L}\p{N}])(?:${currencies})\s?\d`,
    String.raw`\b(?:only|just|for|at|costs?|pay|price)\s\d+[.,]\d{2}(?!\d)`,
  ].join("|"),
  "iu",
);
const messages = {
  overLimit: "Longer than Apple allows for this field.",
  price: "Apple rejects in-app events that name a specific price.",
};

const usage = `Usage: node check-texts.mjs [--promotional-text <text>] [--description <text>] [--whats-new <text>] [--event-name <text>] [--event-short <text>] [--event-long <text>]

  --promotional-text  Text above the description, ${limits["promotional-text"]} characters
  --description       Description, ${limits.description} characters
  --whats-new         What's New in this version, ${limits["whats-new"]} characters
  --event-name        In-app event name, ${limits["event-name"]} characters
  --event-short       In-app event short description, ${limits["event-short"]} characters
  --event-long        In-app event long description, ${limits["event-long"]} characters

Example: node scripts/check-texts.mjs --event-name "June Leaderboard Climb" --event-short "Climb the board before July"`;

const findRules = (field, text) => [
  ...(countChars(text) > limits[field] ? ["overLimit"] : []),
  ...(eventField.test(field) && price.test(text) ? ["price"] : []),
];

export const textsCommand = {
  usage,
  options: Object.fromEntries(
    Object.keys(limits).map((field) => [field, { type: "string" }]),
  ),
  run: (values) => {
    const texts = Object.keys(limits)
      .map((field) => [field, values[field]?.trim()])
      .filter(([, text]) => text);
    if (texts.length === 0) {
      throw usageError(
        `Pass at least one of --${Object.keys(limits).join(", --")}.`,
      );
    }
    return {
      fields: Object.fromEntries(
        texts.map(([field, text]) => [
          field,
          { characters: countChars(text), limit: limits[field] },
        ]),
      ),
      issues: texts.flatMap(([field, text]) =>
        findRules(field, text).map((rule) => ({
          field,
          rule,
          message: messages[rule],
        })),
      ),
    };
  },
};
