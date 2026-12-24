import assert from "node:assert/strict";
import { test } from "node:test";
import { textsCommand } from "../skills/write-app-store-metadata/scripts/texts.mjs";

const rulesOf = (values) =>
  textsCommand.run(values).issues.map(({ field, rule }) => `${field} ${rule}`);

test("measures each text against Apple's limit", () => {
  const { fields } = textsCommand.run({
    "event-name": " June Leaderboard Climb ",
    "promotional-text": "ż".repeat(170),
  });
  assert.deepEqual(fields, {
    "promotional-text": { characters: 170, limit: 170 },
    "event-name": { characters: 22, limit: 30 },
  });
});

test("flags a text over its limit", () => {
  for (const [field, limit] of [
    ["promotional-text", 170],
    ["description", 4000],
    ["whats-new", 4000],
    ["event-name", 30],
    ["event-short", 50],
    ["event-long", 120],
  ]) {
    assert.deepEqual(rulesOf({ [field]: "a".repeat(limit) }), []);
    assert.deepEqual(rulesOf({ [field]: "a".repeat(limit + 1) }), [
      `${field} overLimit`,
    ]);
  }
});

test("flags a price in an event, which App Review rejects", () => {
  for (const text of [
    "Only $5 today",
    "Now 4,99 €",
    "Join for 10 USD",
    "Za 20 zł",
    "¥500 pass",
    "Join for only 4.99",
    "Entry costs 4.50",
    "Only 4,99 now",
    "PLN 20 off",
    "Pay CHF 5",
    "500円",
    "Za 50 Kč",
    "Just $.99",
    "5 dollars",
  ]) {
    assert.deepEqual(rulesOf({ "event-short": text }), ["event-short price"]);
  }
  for (const text of [
    "Win 500 coins",
    "10 usda facts",
    "Day 5 of 30",
    "Run 21.0975 km",
    "Beat level 4.2",
    "Euro 2028 predictions",
    "Beat 3.99 seconds",
    "Run 1.59 km today",
    "Meet the Zeuro 5",
  ]) {
    assert.deepEqual(rulesOf({ "event-short": text }), [], text);
  }
  assert.deepEqual(rulesOf({ "promotional-text": "Now $5" }), []);
});

test("needs at least one text", () => {
  for (const values of [{}, { "event-name": "  " }]) {
    assert.throws(
      () => textsCommand.run(values),
      (error) => error.code === "usage",
    );
  }
});
