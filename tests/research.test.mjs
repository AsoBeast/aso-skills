import assert from "node:assert/strict";
import { test } from "node:test";
import { researchCommand } from "../skills/research-app-store-keywords/scripts/research.mjs";

const now = new Date("2026-12-24T00:00:00Z");
const listed = (
  id,
  name,
  ratingCount,
  releasedAt = "2020-01-01T00:00:00Z",
) => ({
  id: String(id),
  name,
  description: name,
  ratingCount,
  releasedAt,
});
const topTen = (ratingCount, name = "Habit Tracker") =>
  Array.from({ length: 10 }, (_, index) => listed(index, name, ratingCount));

const research = (searches, options = {}) =>
  researchCommand.run(
    { keywords: Object.keys(searches).join(), ...options },
    {
      now,
      report: () => {},
      client: {
        lookup: async () => ({ id: "3", name: "Mine", isIpadOnly: false }),
        search: async (keyword) => searches[keyword],
      },
    },
  );

test("grades the competition from the ratings of the top ten", async () => {
  const small = [
    ...topTen(50_000).slice(3),
    listed(20, "Habit Tracker", 5),
    listed(21, "Habit Tracker", 0),
    listed(22, "Habit Tracker", 999),
  ];
  const { results } = await research({
    "habit tracker": topTen(50_000),
    habit: small,
    tracker: topTen(5_000),
    qzxq: topTen(5),
  });
  assert.deepEqual(
    results.map(({ competition }) => competition.level),
    ["strong", "open", "mixed", "unclear"],
  );
});

test("takes the median of an even number of apps and counts new ones", async () => {
  const { results } = await research({
    habit: [
      listed(1, "Habit", 10, "2026-06-01T00:00:00Z"),
      listed(2, "Habit", 30),
    ],
  });
  assert.equal(results[0].competition.medianRatings, 20);
  assert.equal(results[0].competition.appsUnderOneYear, 1);
  assert.equal(results[0].competition.appsWithKeywordInName, 2);
});

test("marks a keyword without results as unclear", async () => {
  const { results } = await research({ habit: [] });
  assert.equal(results[0].competition.level, "unclear");
  assert.equal(results[0].competition.medianRatings, null);
});

test("adds a position only when an app is given", async () => {
  const without = await research({ habit: topTen(1) });
  assert.equal("position" in without.results[0], false);
  const withApp = await research({ habit: topTen(1) }, { app: "3" });
  assert.equal(withApp.results[0].position, 4);
});

test("suggests phrases that several other apps use in their names", async () => {
  const { nameIdeas } = await research({
    habit: [
      listed(1, "Habit Mood Diary", 1),
      listed(2, "The Mood Diary", 1),
      listed(3, "Mood Diary & Journal", 1),
      listed(3, "Mood Diary & Journal", 1),
      listed(4, "Habit Journal", 1),
    ],
  });
  assert.deepEqual(nameIdeas, [
    { phrase: "diary", apps: 3 },
    { phrase: "mood", apps: 3 },
    { phrase: "mood diary", apps: 3 },
  ]);
});

test("does not join words across punctuation or learn from loose matches", async () => {
  const { nameIdeas } = await research({
    packing: [
      listed(1, "Packing List: Travel", 1),
      listed(2, "Packing List - Travel", 1),
      listed(3, "Packing List & Travel", 1),
    ],
    qzxq: [
      listed(4, "Photo Editor", 1),
      listed(5, "Photo Editor Pro", 1),
      listed(6, "Photo Editor Lab", 1),
    ],
  });
  assert.deepEqual(
    nameIdeas.map(({ phrase }) => phrase),
    ["list", "packing list", "travel"],
  );
});

test("suggests no pieces of Chinese, Japanese or Korean words", async () => {
  const { nameIdeas } = await research({
    習慣: [
      listed(1, "習慣 ルーティン管理 Planner", 1),
      listed(2, "習慣 朝のルーティン Planner", 1),
      listed(3, "習慣 ルーティンタイマー Planner", 1),
    ],
  });
  assert.deepEqual(nameIdeas, [{ phrase: "planner", apps: 3 }]);
});

test("one small app keeps a keyword out of the strong level", async () => {
  const { results } = await research({
    habit: [...topTen(50_000).slice(1), listed(20, "Habit Tracker", 5)],
  });
  assert.equal(results[0].competition.level, "mixed");
});

test("measures the competition without the app that asked", async () => {
  const apps = [
    ...topTen(50_000).map((app) =>
      app.id === "3" ? { ...app, ratingCount: 5 } : app,
    ),
    listed(20, "Habit Tracker", 50_000),
  ];
  const alone = await research({ habit: apps });
  const asked = await research({ habit: apps }, { app: "3" });
  assert.equal(alone.results[0].competition.smallApps, 1);
  assert.equal(alone.results[0].competition.level, "mixed");
  assert.equal(asked.results[0].competition.smallApps, 0);
  assert.equal(asked.results[0].competition.level, "strong");
  assert.equal(asked.results[0].position, 4);
  assert.equal(asked.results[0].topApps.length, 10);
});

test("leaves the name of the given app out of the ideas", async () => {
  const names = [
    listed(1, "Habit Mood", 1),
    listed(2, "Habit Mood", 1),
    listed(3, "Habit Mood", 1),
  ];
  const { nameIdeas } = await research({ habit: names }, { app: "3" });
  assert.deepEqual(nameIdeas, []);
});

test("counts names that write the keyword with accents", async () => {
  const { results } = await research({
    musica: [listed(1, "Música: Offline", 5), listed(2, "Radio", 5)],
  });
  assert.equal(results[0].competition.appsWithKeywordInName, 1);
});
