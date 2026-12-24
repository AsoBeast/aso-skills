import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkMetadata,
  metadataCommand,
} from "../skills/write-app-store-metadata/scripts/metadata.mjs";

const check = (fields) =>
  checkMetadata({ name: "", subtitle: "", keywords: "", ...fields });
const rulesOf = (fields) => check(fields).issues.map(({ rule }) => rule);
const issueOf = (fields, rule) =>
  check(fields).issues.find((issue) => issue.rule === rule);

test("accepts a clean draft", () => {
  const report = check({
    name: "Habit Garden",
    subtitle: "Build routines that stick",
    keywords: "streak,planner,mood",
  });
  assert.deepEqual(report.issues, []);
  assert.equal(report.cleanedKeywords, "streak,planner,mood");
});

test("finds every way to waste the keyword field", () => {
  const report = check({
    name: "Habit Garden",
    subtitle: "Daily goals",
    keywords: "habit, goals,the,streak,streak,streaks,,ab,#fun,goal",
    categories: ["Productivity"],
  });
  assert.deepEqual(
    new Set(report.issues.map(({ rule }) => rule)),
    new Set([
      "extraSpaces",
      "emptyKeywords",
      "tooShort",
      "specialCharacters",
      "fillerWords",
      "alreadyInName",
      "alreadyInSubtitle",
      "duplicates",
      "plurals",
    ]),
  );
  assert.equal(report.cleanedKeywords, "streak,ab,#fun");
});

test("measures limits in characters and warns about bytes", () => {
  const japanese = "習".repeat(50);
  const report = check({ keywords: japanese });
  assert.equal(report.fields.keywords.characters, 50);
  assert.equal(report.fields.keywords.bytes, 150);
  assert.deepEqual(rulesOf({ keywords: japanese }), ["overBytes"]);
  assert.deepEqual(rulesOf({ keywords: "a".repeat(101) }), ["overLimit"]);
  assert.deepEqual(rulesOf({ keywords: "a".repeat(100) }), []);
  assert.deepEqual(rulesOf({ name: "a".repeat(31) }), ["overLimit"]);
});

test("keeps short words of scripts that write them that way", () => {
  assert.equal(check({ keywords: "習慣,目標" }).cleanedKeywords, "習慣,目標");
});

test("applies filler and plural rules to English drafts only", () => {
  const german = { keywords: "was,tag,tags", locale: "de-DE" };
  assert.deepEqual(rulesOf(german), []);
  assert.equal(check(german).languageRules, "skipped");
  assert.deepEqual(rulesOf({ ...german, locale: "en-GB" }), [
    "fillerWords",
    "plurals",
  ]);
});

test("repeats between name and subtitle belong to the subtitle", () => {
  const issue = issueOf(
    { name: "Habit Garden", subtitle: "Habit goals" },
    "alreadyInName",
  );
  assert.equal(issue.field, "subtitle");
  assert.deepEqual(issue.words, ["Habit"]);
});

test("shows which target phrases the draft covers", () => {
  const { targets } = check({
    name: "Habit Garden",
    subtitle: "Daily goals",
    keywords: "tracker,streaks",
    targets: ["daily habit tracker", "the goal streak", "mood diary"],
  });
  assert.deepEqual(targets, [
    {
      phrase: "daily habit tracker",
      isCovered: true,
      missingWords: [],
      ignoredWords: [],
    },
    {
      phrase: "the goal streak",
      isCovered: true,
      missingWords: [],
      ignoredWords: ["the"],
    },
    {
      phrase: "mood diary",
      isCovered: false,
      missingWords: ["mood", "diary"],
      ignoredWords: [],
    },
  ]);
});

test("does not call a target made of filler words covered", () => {
  const { targets } = check({ name: "Habit", targets: ["best app"] });
  assert.deepEqual(targets[0], {
    phrase: "best app",
    isCovered: false,
    missingWords: ["best", "app"],
    ignoredWords: [],
  });
});

test("counts the category as covered and calls game a generic word", () => {
  const fields = { name: "Sum Sprint", keywords: "math,game" };
  assert.deepEqual(rulesOf(fields), ["fillerWords"]);
  const { targets } = check({
    ...fields,
    categories: ["Education"],
    targets: ["math education", "math game"],
  });
  assert.deepEqual(
    targets.map(({ isCovered }) => isCovered),
    [true, true],
  );
});

test("does not flag a keyword phrase that uses single spaces", () => {
  assert.deepEqual(rulesOf({ keywords: "real estate,house" }), []);
});

test("asks for at least one field and a valid locale", () => {
  const usage = (error) => error.code === "usage";
  assert.throws(() => metadataCommand.run({}), usage);
  assert.throws(() => metadataCommand.run({ name: " " }), usage);
  assert.throws(
    () => metadataCommand.run({ name: "Habit", locale: "not a locale" }),
    usage,
  );
});

test("finds a word repeated inside the name", () => {
  const issue = issueOf({ name: "Habit by Habit" }, "duplicates");
  assert.equal(issue.field, "name");
  assert.deepEqual(issue.words, ["Habit"]);
});

test("flags a two letter keyword and keeps it", () => {
  const { cleanedKeywords, issues } = check({ keywords: "ai,ai chat,mood" });
  assert.equal(cleanedKeywords, "ai,chat,mood");
  assert.deepEqual(
    issues.map(({ rule }) => rule),
    ["tooShort", "duplicates"],
  );
  const [target] = check({ keywords: "tv", targets: ["tv remote"] }).targets;
  assert.deepEqual(target.missingWords, ["remote"]);
});

test("treats app as generic in every language", () => {
  const german = {
    name: "Haushaltsbuch",
    keywords: "app,budget",
    targets: ["haushaltsbuch app"],
    locale: "de-DE",
  };
  assert.equal(check(german).cleanedKeywords, "budget");
  assert.deepEqual(issueOf(german, "fillerWords").words, ["app"]);
  const [target] = check({ ...german, keywords: "budget" }).targets;
  assert.equal(target.isCovered, true);
  assert.deepEqual(target.ignoredWords, ["app"]);
});

test("flags generic words inside a phrase without cutting them out", () => {
  const fields = { keywords: "new york,new jersey,to do,best" };
  assert.equal(check(fields).cleanedKeywords, "new york,jersey,to do");
  assert.deepEqual(issueOf(fields, "fillerWords").words, [
    "new",
    "to",
    "do",
    "best",
  ]);
});

test("names the generic words a covered target leaves out", () => {
  const targets = ["new york", "york"];
  assert.deepEqual(check({ keywords: "york", targets }).targets, [
    {
      phrase: "new york",
      isCovered: true,
      missingWords: [],
      ignoredWords: ["new"],
    },
    { phrase: "york", isCovered: true, missingWords: [], ignoredWords: [] },
  ]);
  const [covered] = check({ keywords: "new york", targets }).targets;
  assert.deepEqual(covered.ignoredWords, []);
});

test("tells apart words that differ only in a closing symbol", () => {
  const fields = { keywords: "c++,c#,c++,#fun,fun" };
  assert.equal(check(fields).cleanedKeywords, "c++,c#,#fun");
  assert.deepEqual(issueOf(fields, "tooShort").words, ["c#"]);
  assert.deepEqual(issueOf(fields, "duplicates").words, ["c++", "fun"]);
  const draft = { name: "C++: Learn", keywords: "c#", targets: ["learn c#"] };
  assert.deepEqual(rulesOf(draft), ["specialCharacters", "tooShort"]);
  const { targets } = check({ ...draft, keywords: "code" });
  assert.deepEqual(targets[0].missingWords, ["c#"]);
});

test("flags the developer name, which people can already search", () => {
  const fields = { keywords: "garden,labs,mood", developer: "Garden Labs" };
  assert.equal(check(fields).cleanedKeywords, "mood");
  assert.deepEqual(issueOf(fields, "alreadyInDeveloper").words, [
    "garden",
    "labs",
  ]);
  assert.deepEqual(
    check({ ...fields, targets: ["garden mood"] }).targets[0].missingWords,
    [],
  );
});

test("splits a field at other separators and asks for plain commas", () => {
  const fields = {
    name: "植物",
    keywords: "植物、水やり，肥料;花",
    locale: "ja",
  };
  assert.equal(check(fields).cleanedKeywords, "水やり,肥料,花");
  assert.deepEqual(rulesOf(fields), ["otherSeparators", "alreadyInName"]);
});

test("refuses a language name in place of its code", () => {
  assert.throws(
    () => metadataCommand.run({ name: "Habit", locale: "english" }),
    (error) => error.code === "usage",
  );
});
