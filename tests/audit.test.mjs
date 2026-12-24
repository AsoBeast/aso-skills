import assert from "node:assert/strict";
import { test } from "node:test";
import { SkillError } from "../src/errors.mjs";
import {
  auditCommand,
  auditListing,
} from "../skills/audit-app-store-listing/scripts/audit.mjs";

const now = new Date("2026-12-24T00:00:00Z");
const listing = (overrides = {}) => ({
  id: "1",
  name: "Habit Garden: Daily Tracker",
  developer: "Garden Labs",
  url: "u",
  description:
    "Build a habit that lasts and see how you grow every day.\n• Streaks\nLoved by 20,000+ users. Try it today and get the first week for free.",
  genres: ["Productivity"],
  screenshots: 8,
  ipadScreenshots: 3,
  isUniversal: true,
  isIpadOnly: false,
  averageRating: 4.8,
  ratingCount: 100_000,
  version: "2.1",
  releasedAt: "2025-01-10T08:00:00Z",
  updatedAt: "2026-12-20T08:00:00Z",
  releaseNotes: "Streaks can now be paused while you are away on holiday.",
  languages: Array.from({ length: 10 }, (_, index) => `L${index}`),
  ...overrides,
});
const checkOf = (overrides, id) =>
  auditListing(listing(overrides), now).checks.find((check) => check.id === id);

test("scores a complete listing near the top with nothing to fix", () => {
  const report = auditListing(listing(), now);
  assert.ok(report.score >= 98);
  assert.equal(report.grade, "A");
  assert.deepEqual(report.fixes, []);
});

test("orders fixes by the points they return", () => {
  const { fixes } = auditListing(
    listing({ screenshots: 1, ratingCount: 0, updatedAt: "2024-01-01" }),
    now,
  );
  const points = fixes.map(({ points }) => points);
  assert.ok(points.length >= 3);
  assert.deepEqual(
    points,
    points.toSorted((first, second) => second - first),
  );
});

test("the score and the points still open add up to 100", () => {
  const report = auditListing(listing({ screenshots: 0, name: "Go" }), now);
  const open = report.checks.reduce((total, { points }) => total + points, 0);
  assert.ok(Math.abs(report.score + open - 100) < 1.5);
});

test("does not judge English wording in another language", () => {
  const report = auditListing(
    listing({
      description: "Baue Gewohnheiten auf und verfolge deine Ziele jeden Tag.",
      releaseNotes: "Fehlerbehebungen und Verbesserungen für alle Geräte.",
    }),
    now,
  );
  const ids = report.checks.map(({ id }) => id);
  assert.equal(ids.includes("descriptionCallToAction"), false);
  assert.equal(ids.includes("descriptionSocialProof"), false);
  assert.ok(report.notMeasured.includes("descriptionCallToAction"));
  assert.ok(ids.includes("descriptionFormatting"));
});

test("never claims to have read the subtitle or keyword field", () => {
  const { notMeasured } = auditListing(listing(), now);
  assert.ok(notMeasured.includes("subtitle"));
  assert.ok(notMeasured.includes("keywordField"));
});

test("skips the average of an app without ratings", () => {
  assert.equal(
    checkOf({ ratingCount: 0, averageRating: 0 }, "ratingAverage"),
    undefined,
  );
  assert.equal(checkOf({ ratingCount: 0 }, "ratingCount").status, "fix");
});

test("counts iPad screenshots for an iPad only app", () => {
  const ipadOnly = { isUniversal: false, isIpadOnly: true, screenshots: 0 };
  assert.equal(
    checkOf({ ...ipadOnly, ipadScreenshots: 8 }, "screenshots").status,
    "good",
  );
  assert.equal(checkOf(ipadOnly, "ipadScreenshots"), undefined);
});

test("does not judge screenshots that Apple did not return", () => {
  const none = { screenshots: 0, ipadScreenshots: 0 };
  const report = auditListing(listing(none), now);
  assert.equal(checkOf(none, "screenshots"), undefined);
  assert.ok(report.notMeasured.includes("screenshots"));
  assert.equal(
    report.fixes.some(({ id }) => id === "screenshots"),
    false,
  );
});

test("says that the language check counts the app, not the listing", () => {
  const { fixes } = auditListing(listing({ languages: ["EN"] }), now);
  assert.match(fixes.find(({ id }) => id === "languages").fix, /app itself/);
});

test("counts a Chinese, Japanese or Korean character as two for the name length", () => {
  const japanese = checkOf(
    { name: "習慣トラッカー毎日の記録と目標" },
    "nameLength",
  );
  const latin = checkOf({ name: "Habit Tracker X" }, "nameLength");
  assert.equal(japanese.status, "good");
  assert.match(japanese.detail, /^15 of 30 characters/);
  assert.notEqual(latin.status, "good");
  assert.match(latin.detail, /^15 of 30 characters/);
});

test("flags iPad screenshots missing from a universal app", () => {
  assert.equal(
    checkOf({ ipadScreenshots: 0 }, "ipadScreenshots").status,
    "fix",
  );
});

test("reports repeated words and trademark signs in the name", () => {
  const check = checkOf({ name: "Habit™ Tracker Habit" }, "nameRepeats");
  assert.match(check.detail, /habit/);
  assert.match(check.detail, /™/);
});

test("handles an empty description, no release date and no languages", () => {
  const report = auditListing(
    listing({
      description: "  ",
      releaseNotes: "",
      updatedAt: null,
      languages: [],
    }),
    now,
  );
  assert.equal(
    report.checks.find(({ id }) => id === "descriptionOpening").status,
    "fix",
  );
  assert.ok(report.notMeasured.includes("lastUpdate"));
  assert.ok(report.notMeasured.includes("languages"));
  assert.ok(Number.isInteger(report.score));
});

test("treats a release date in the future as today", () => {
  assert.equal(
    checkOf({ updatedAt: "2027-01-05T00:00:00Z" }, "lastUpdate").status,
    "good",
  );
});

const runAudit = (values, lookup) =>
  auditCommand.run(values, { now, report: () => {}, client: { lookup } });

test("compares with competitors and names the ones it could not read", async () => {
  const report = await runAudit(
    { app: "1", compare: "2, 3" },
    async ({ id }) => {
      if (id === "3") throw new SkillError("app_not_found", "missing");
      return listing({ id });
    },
  );
  assert.deepEqual(
    report.competitors.map(({ app, error }) => app?.id ?? error.code),
    ["2", "app_not_found"],
  );
});

test("rejects comparing an app with itself or with too many apps", async () => {
  const lookup = async ({ id }) => listing({ id });
  const usage = (error) => error.code === "usage";
  await assert.rejects(runAudit({ app: "1", compare: "1" }, lookup), usage);
  await assert.rejects(
    runAudit({ app: "1", compare: "2,3,4,5,6,7" }, lookup),
    usage,
  );
});

test("stops when Apple does not answer for the audited app", async () => {
  await assert.rejects(
    runAudit({ app: "1" }, async () => {
      throw new SkillError("unavailable", "down");
    }),
    (error) => error.code === "unavailable",
  );
});

test("accepts a full Japanese sentence that needs few characters", () => {
  const japanese = {
    description: "いい人生は、いい習慣から。\n毎日の記録を続けよう。",
    releaseNotes: "記録画面の表示を速くし、通知の不具合を直しました。",
  };
  assert.equal(checkOf(japanese, "descriptionOpening").status, "good");
  assert.equal(checkOf(japanese, "releaseNotes").status, "good");
});

test("stops asking about competitors once Apple limits requests", async () => {
  const asked = [];
  const { competitors } = await runAudit(
    { app: "1", compare: "2,3,4" },
    async ({ id }) => {
      asked.push(id);
      if (id === "2") throw new SkillError("rate_limited", "wait");
      return listing({ id });
    },
  );
  assert.deepEqual(asked, ["1", "2"]);
  assert.deepEqual(
    competitors.map(({ reference, error }) => [reference.id, error.code]),
    [
      ["2", "rate_limited"],
      ["3", "rate_limited"],
      ["4", "rate_limited"],
    ],
  );
});

const english = "This app helps you to plan the day and it is made for you.";

test("reads the whole first line as the opening", () => {
  const openings = {
    "ZEN.COM is a multicurrency account with a card.": "good",
    "1.1.1.1 w/ WARP makes your Internet more private.": "good",
    "Keep your books. Sort your tax.": "good",
    "Tutorials\n\nAlign the camera with the moon and wait.": "improve",
    "Welcome to our app, the best place for your notes.": "fix",
  };
  for (const [description, status] of Object.entries(openings)) {
    assert.equal(
      checkOf({ description }, "descriptionOpening").status,
      status,
      description,
    );
  }
});

test("shortens a long opening in the detail", () => {
  const { detail } = checkOf(
    { description: "word ".repeat(200) },
    "descriptionOpening",
  );
  assert.ok(detail.length < 150);
  assert.ok(detail.endsWith("…"));
});

test("counts only claims about other people as social proof", () => {
  const claims = [
    "Trusted by over 100 million people",
    "Our community of more than 2 million Hello Vino app users",
    "With over one million downloads",
    "Loved by millions of players",
    "Join over 78 million users",
    "Abel has been featured in Men's Health",
    "An award-winning editor",
    "The #1 habit app",
    "20,000+ ratings",
    "Apple Design Award winner",
  ];
  const otherText = [
    "Tap on View Cart to review your order",
    "Our team reviews reported content",
    "Over 10+ quality settings",
    "Easy for new users",
    "A full featured client",
    "Your trusted loan app",
    "Press record to start",
    "A game for 2 players",
    "Works with 50+ templates for families",
    "10k steps with friends and people",
  ];
  const statusOf = (text) =>
    checkOf({ description: `${english}\n${text}.` }, "descriptionSocialProof")
      .status;
  for (const text of claims) assert.equal(statusOf(text), "good", text);
  for (const text of otherText) assert.equal(statusOf(text), "improve", text);
});

test("counts only an invitation as a call to action", () => {
  const invitations = [
    "Download the free app",
    "GET STARTED FREE: smart lists",
    "• Try the first week",
    "- Join the beta",
    "Open the door and join today",
  ];
  const otherText = [
    "It does not sell, install or activate profiles",
    "PRO is free to download and play",
    "You may need to re-install the app",
    "Free, with an optional upgrade to do more",
  ];
  const statusOf = (text) =>
    checkOf({ description: `${english}\n${text}.` }, "descriptionCallToAction")
      .status;
  for (const text of invitations) assert.equal(statusOf(text), "good", text);
  for (const text of otherText) assert.equal(statusOf(text), "improve", text);
});

test("does not call every sentence with try a call to action", () => {
  for (const text of ["Try to stay calm", "Do not try to do it by hand"]) {
    const { status } = checkOf(
      { description: `${english}\n${text}.` },
      "descriptionCallToAction",
    );
    assert.equal(status, "improve", text);
  }
});

test("reads a competitor named twice only once", async () => {
  const { competitors } = await runAudit(
    { app: "1", compare: "2,id2" },
    async ({ id }) => listing({ id }),
  );
  assert.equal(competitors.length, 1);
});

const runKeywordAudit = (values, apps) =>
  auditCommand.run(
    { app: "1", ...values },
    {
      client: {
        lookup: async ({ id }) => listing({ id }),
        search: async () => {
          if (apps instanceof Error) throw apps;
          return apps;
        },
      },
      report: () => {},
      now,
    },
  );

test("compares with the first apps in the results for a keyword", async () => {
  const apps = ["7", "1", "2", "3", "4", "5", "6"].map((id) => listing({ id }));
  const result = await runKeywordAudit({ keyword: "habit tracker" }, apps);
  assert.deepEqual(result.keyword, {
    text: "habit tracker",
    position: 2,
    resultCount: 7,
    isLooseMatch: false,
  });
  assert.deepEqual(
    result.competitors.map(({ app }) => app.id),
    ["7", "2", "3", "4", "5"],
  );
});

test("says when a keyword has no results to compare with", async () => {
  const result = await runKeywordAudit({ keyword: "zzqqy" }, []);
  assert.deepEqual(result.keyword, {
    text: "zzqqy",
    position: null,
    resultCount: 0,
    isLooseMatch: false,
  });
  assert.deepEqual(result.competitors, []);
});

test("says when the apps for a keyword do not mention it", async () => {
  const apps = ["7", "8"].map((id) => listing({ id }));
  const result = await runKeywordAudit({ keyword: "zxqv" }, apps);
  assert.equal(result.keyword.isLooseMatch, true);
  assert.equal(result.keyword.resultCount, 2);
});

test("keeps the audit when the search for the keyword fails", async () => {
  for (const code of ["rate_limited", "unavailable"]) {
    const result = await runKeywordAudit(
      { keyword: "habit" },
      new SkillError(code, "Apple did not answer."),
    );
    assert.equal(result.score > 0, true);
    assert.deepEqual(result.keyword, {
      text: "habit",
      error: { code, message: "Apple did not answer." },
    });
    assert.deepEqual(result.competitors, []);
  }
});

test("stops when the country of a keyword audit does not exist", async () => {
  await assert.rejects(
    runKeywordAudit(
      { keyword: "habit" },
      new SkillError("invalid_country", "No such storefront."),
    ),
    (error) => error.code === "invalid_country",
  );
});

test("rejects two ways to pick competitors and more than one keyword", async () => {
  for (const values of [
    { compare: "2", keyword: "habit" },
    { keyword: "habit,mood" },
    { keyword: "" },
  ]) {
    await assert.rejects(
      runKeywordAudit(values, []),
      (error) => error.code === "usage" && /--keyword\b/.test(error.message),
    );
  }
});
