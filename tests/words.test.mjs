import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contentWords,
  countBytes,
  countChars,
  foldAccents,
  isEnglish,
  singularForms,
  wordKey,
  wordsOf,
} from "../src/words.mjs";

test("counts an emoji and a Japanese character as one character each", () => {
  assert.equal(countChars("習慣😀"), 3);
  assert.equal(countBytes("習慣😀"), 10);
});

test("counts composed and decomposed accents the same", () => {
  assert.equal(countChars("cafe\u0301"), countChars("café"));
});

test("compares words without case, accents encoding or punctuation", () => {
  assert.equal(wordKey("To-Do!"), "todo");
  assert.equal(wordKey("CAFE\u0301"), "café");
  assert.equal(wordKey("İstanbul"), "istanbul");
  assert.equal(wordKey("#@"), "");
});

test("splits text without spaces into words", () => {
  assert.deepEqual(wordsOf("Habit Tracker: Goals"), [
    "habit",
    "tracker",
    "goals",
  ]);
  assert.ok(wordsOf("習慣の記録").includes("習慣"));
});

test("drops filler words from content words", () => {
  assert.deepEqual(contentWords("The best app for running"), ["running"]);
});

test("lists the singular forms of English plurals only", () => {
  assert.ok(singularForms("stories").includes("story"));
  assert.ok(singularForms("boxes").includes("box"));
  assert.deepEqual(singularForms("fitness"), []);
  assert.deepEqual(singularForms("gps"), []);
});

test("recognises English prose and rejects German and empty text", () => {
  assert.equal(
    isEnglish("Build a habit that lasts and see how you grow every day."),
    true,
  );
  assert.equal(
    isEnglish("Baue Gewohnheiten auf und verfolge deine Ziele jeden Tag."),
    false,
  );
  assert.equal(isEnglish(""), false);
});

test("does not take German with short shared words for English", () => {
  assert.equal(
    isEnglish(
      "Alle Pflanzen an einem Ort. Du siehst in der App, was am Morgen zu tun ist, und so vergisst du nie wieder das Gießen.",
    ),
    false,
  );
});

test("folds accents but keeps Japanese sound marks", () => {
  assert.equal(foldAccents("Música Ångström"), "Musica Angstrom");
  assert.equal(foldAccents("が"), "が");
});
