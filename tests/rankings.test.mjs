import assert from "node:assert/strict";
import { test } from "node:test";
import { SkillError } from "../src/errors.mjs";
import { rankingsCommand } from "../skills/check-app-store-rankings/scripts/rankings.mjs";

const silent = () => {};
const listed = (id, name, description = "") => ({
  id,
  name,
  description,
  ratingCount: 10,
});
const target = { ...listed("9", "Habit Garden"), url: "u", isIpadOnly: false };

const check = (searches, options = {}) =>
  rankingsCommand.run(
    { app: "9", keywords: Object.keys(searches).join(), ...options },
    {
      report: silent,
      client: {
        lookup: async () => target,
        search: async (keyword) => {
          const found = searches[keyword];
          if (typeof found === "string") throw new SkillError(found, found);
          return found;
        },
      },
    },
  );

test("reports the position of the app by id, not by name", async () => {
  const { results, complete } = await check({
    habit: [listed("2", "Habit Garden"), target],
  });
  assert.equal(results[0].status, "found");
  assert.equal(results[0].position, 2);
  assert.equal(complete, true);
});

test("keeps an app outside the results apart from an unchecked keyword", async () => {
  const { results, complete } = await check({
    habit: [listed("2", "Habit")],
    streak: "unavailable",
  });
  assert.equal(results[0].status, "outside_results");
  assert.equal(results[0].position, null);
  assert.equal(results[0].resultCount, 1);
  assert.deepEqual(results[1], {
    keyword: "streak",
    status: "not_checked",
    reason: "unavailable",
  });
  assert.equal(complete, false);
});

test("flags a keyword that no top app mentions", async () => {
  const { results } = await check({
    qzxq: [target],
    garden: [target],
    習慣: [listed("3", "習慣の記録")],
  });
  assert.deepEqual(
    results.map(({ isLooseMatch }) => isLooseMatch),
    [true, false, false],
  );
});

test("handles a keyword without any results", async () => {
  const { results } = await check({ habit: [] });
  assert.equal(results[0].status, "outside_results");
  assert.equal(results[0].resultCount, 0);
  assert.deepEqual(results[0].topApps, []);
});

test("uses the storefront of the link unless a country is given", async () => {
  const link = "https://apps.apple.com/de/app/habit/id9";
  assert.equal((await check({ habit: [] }, { app: link })).country, "de");
  const chosen = await check({ habit: [] }, { app: link, country: "FR" });
  assert.equal(chosen.country, "fr");
});

test("asks for the missing app", async () => {
  await assert.rejects(
    check({ habit: [] }, { app: undefined }),
    (error) => error.code === "usage",
  );
});
