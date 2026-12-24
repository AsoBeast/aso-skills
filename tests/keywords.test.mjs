import assert from "node:assert/strict";
import { test } from "node:test";
import { SkillError } from "../src/errors.mjs";
import {
  isLooseMatch,
  parseCountry,
  parseKeywords,
  searchKeywords,
} from "../src/keywords.mjs";
import { parseTerms } from "../src/words.mjs";

const usage = (error) => error.code === "usage";

test("splits, trims and deduplicates keywords", () => {
  assert.deepEqual(
    parseKeywords(" habit  tracker, Habit Tracker,,習慣、routine\nstreak "),
    ["habit tracker", "習慣", "routine", "streak"],
  );
});

test("refuses no keywords and too many keywords", () => {
  assert.throws(() => parseKeywords(undefined), usage);
  assert.throws(() => parseKeywords(" , "), usage);
  const many = Array.from({ length: 31 }, (_, index) => `word${index}`);
  assert.throws(() => parseKeywords(many.join()), usage);
  assert.equal(parseKeywords(many.slice(1).join()).length, 30);
});

test("accepts an empty optional list", () => {
  assert.deepEqual(parseTerms(undefined), []);
});

test("reads the storefront and explains the common mistake uk", () => {
  assert.equal(parseCountry("DE"), "de");
  assert.equal(parseCountry(undefined, "fr"), "fr");
  assert.equal(parseCountry(undefined), "us");
  assert.throws(() => parseCountry("germany"), usage);
  assert.throws(() => parseCountry("uk"), /gb/);
});

const clientFailingWith = (failures) => {
  const asked = [];
  return {
    asked,
    search: async (keyword) => {
      asked.push(keyword);
      const code = failures[keyword];
      if (code) throw new SkillError(code, code);
      return [];
    },
  };
};

test("keeps going after one failed search", async () => {
  const client = clientFailingWith({ b: "unavailable" });
  const searches = await searchKeywords(client, {
    keywords: ["a", "b", "c"],
    country: "us",
  });
  assert.deepEqual(
    searches.map(({ failure }) => failure),
    [undefined, "unavailable", undefined],
  );
});

test("stops asking once Apple limits requests", async () => {
  const client = clientFailingWith({ b: "rate_limited" });
  const searches = await searchKeywords(client, {
    keywords: ["a", "b", "c"],
    country: "us",
  });
  assert.deepEqual(client.asked, ["a", "b"]);
  assert.deepEqual(
    searches.map(({ failure }) => failure),
    [undefined, "rate_limited", "rate_limited"],
  );
});

test("fails when nothing was checked or the storefront is unknown", async () => {
  await assert.rejects(
    searchKeywords(clientFailingWith({ a: "unavailable" }), {
      keywords: ["a"],
      country: "us",
    }),
    (error) => error.code === "unavailable",
  );
  await assert.rejects(
    searchKeywords(clientFailingWith({ b: "invalid_country" }), {
      keywords: ["a", "b"],
      country: "zz",
    }),
    (error) => error.code === "invalid_country",
  );
});

test("finds a keyword typed without its accents", () => {
  const apps = [{ name: "Música Offline", description: "Hörbücher" }];
  for (const keyword of ["musica", "música", "müsica", "horbucher"]) {
    assert.equal(isLooseMatch(keyword, apps), false, keyword);
  }
});

test("does not take filler or a part of another word for the keyword", () => {
  const apps = [
    { name: "Start Invoices", description: "Uses your location for a map." },
  ];
  for (const keyword of ["cat", "art", "zzqx for a dog"]) {
    assert.equal(isLooseMatch(keyword, apps), true, keyword);
  }
  assert.equal(isLooseMatch("map", apps), false);
  assert.equal(isLooseMatch("invoice", apps), false);
  assert.equal(
    isLooseMatch("習慣", [{ name: "習慣化アプリ", description: "" }]),
    false,
  );
  assert.equal(
    isLooseMatch("to do", [{ name: "To Do", description: "" }]),
    false,
  );
});
