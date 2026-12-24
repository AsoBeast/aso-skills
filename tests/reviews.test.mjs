import assert from "node:assert/strict";
import { test } from "node:test";
import { createReviewFeed } from "../skills/analyze-app-store-reviews/scripts/review-feed.mjs";
import { reviewsCommand } from "../skills/analyze-app-store-reviews/scripts/reviews.mjs";
import { createAppleClient } from "../src/apple.mjs";
import {
  appRecord,
  appleResults,
  fakeClock,
  fakeFetch,
  jsonResponse,
} from "./fakes.mjs";

const entry = (id, overrides = {}) => ({
  id: { label: String(id) },
  author: { name: { label: "Private Person" }, uri: { label: "private-link" } },
  "im:rating": { label: "5" },
  "im:version": { label: "2.1" },
  title: { label: "Great" },
  content: { label: "It keeps my streak." },
  updated: { label: "2026-12-20T09:00:00-07:00" },
  ...overrides,
});

const fullPage = (page) =>
  Array.from({ length: 50 }, (_, index) => entry(page * 100 + index));

const feedOf = (entries) => jsonResponse({ feed: { entry: entries } });
const emptyFeed = () => jsonResponse({ feed: { author: {} } });

const run = async (values, replyToPage, record = appRecord()) => {
  const requested = [];
  const { fetch } = fakeFetch((url) => {
    const page = Number(url.pathname.match(/page=(\d+)/)?.[1]);
    if (!page) return appleResults([record]);
    requested.push(url);
    return replyToPage(
      page,
      requested.filter(({ pathname }) => pathname === url.pathname).length,
    );
  });
  const clock = fakeClock();
  const result = await reviewsCommand.run(
    { app: "1", ...values },
    {
      client: createAppleClient({ fetch, ...clock }),
      feed: createReviewFeed({ fetch, ...clock }),
      report: () => {},
      now: new Date("2026-12-24T10:00:00Z"),
    },
  );
  return { result, requested };
};

const hasCode = (code) => (error) => error.code === code;

test("reads reviews without the names of the people who wrote them", async () => {
  const { result } = await run({}, () => feedOf([entry(7)]));
  assert.deepEqual(result.reviews, [
    {
      number: 1,
      stars: 5,
      version: "2.1",
      date: "2026-12-20",
      title: "Great",
      text: "It keeps my streak.",
    },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /Private Person|private-link/);
});

test("reads a single review that Apple sends without a list", async () => {
  const { result } = await run({}, () => feedOf(entry(7)));
  assert.equal(result.sample.reviews, 1);
});

test("asks again when Apple answers with an empty page", async () => {
  const { result, requested } = await run({}, (page, attempt) =>
    attempt < 12 ? emptyFeed() : feedOf([entry(1)]),
  );
  assert.equal(requested.length, 12);
  assert.equal(result.complete, true);
  const nonces = requested.map(({ searchParams }) => searchParams.get("nonce"));
  assert.equal(new Set(nonces).size, 12);
});

test("stops at the last page, which is not full", async () => {
  const { result, requested } = await run({}, (page) =>
    feedOf(page === 1 ? fullPage(1) : [entry(900)]),
  );
  assert.equal(requested.length, 2);
  assert.equal(result.sample.reviews, 51);
  assert.equal(result.complete, true);
  assert.equal(result.missingReason, null);
});

test("stops at a page that stays empty and names every page it lacks", async () => {
  const { result, requested } = await run({ pages: "4" }, (page) =>
    page === 1 ? feedOf(fullPage(1)) : emptyFeed(),
  );
  assert.deepEqual(result.pagesMissing, [2, 3, 4]);
  assert.equal(result.missingReason, "empty_page");
  assert.equal(result.complete, false);
  assert.equal(result.sample.reviews, 50);
  assert.equal(requested.length, 31);
});

test("does not call an app without reviews when the first page stays empty", async () => {
  const { result } = await run({}, emptyFeed);
  assert.equal(result.complete, false);
  assert.deepEqual(result.pagesMissing, [1, 2, 3, 4]);
  assert.equal(result.sample.reviews, 0);
  assert.equal(result.sample.averageStars, null);
});

test("asks for no reviews when nobody rated the app", async () => {
  const { result, requested } = await run(
    {},
    () => assert.fail(),
    appRecord({ userRatingCount: 0, averageUserRating: 0 }),
  );
  assert.equal(requested.length, 0);
  assert.equal(result.complete, true);
  assert.deepEqual(result.storeRating, { average: 0, count: 0 });
});

test("keeps what it read when Apple starts limiting requests", async () => {
  const { result } = await run({ pages: "4" }, (page) =>
    page === 1 ? feedOf(fullPage(1)) : jsonResponse({}, 403),
  );
  assert.equal(result.sample.reviews, 50);
  assert.deepEqual(result.pagesMissing, [2, 3, 4]);
  assert.equal(result.missingReason, "rate_limited");
});

test("fails when Apple limits or drops the first page", async () => {
  await assert.rejects(
    run({}, () => jsonResponse({}, 429)),
    hasCode("rate_limited"),
  );
  await assert.rejects(
    run({}, () => jsonResponse({}, 503)),
    hasCode("unavailable"),
  );
});

test("survives a failed answer between good ones", async () => {
  const { result } = await run({}, (page, attempt) =>
    attempt < 3 ? jsonResponse({}, 503) : feedOf([entry(1)]),
  );
  assert.equal(result.sample.reviews, 1);
});

test("counts a review that moved to the next page once", async () => {
  const { result } = await run({ pages: "2" }, (page) =>
    feedOf(page === 1 ? fullPage(1) : [entry(149), entry(900)]),
  );
  assert.equal(result.sample.reviews, 51);
});

test("skips entries without a star rating and still reads the next page", async () => {
  const unrated = entry(150, { "im:rating": undefined });
  const { result } = await run({ pages: "2" }, (page) =>
    feedOf(page === 1 ? [unrated, ...fullPage(1).slice(1)] : [entry(900)]),
  );
  assert.equal(result.sample.reviews, 50);
});

const rated = (id, stars, version, text = "Fine") =>
  entry(id, {
    "im:rating": { label: String(stars) },
    "im:version": { label: version },
    content: { label: text },
  });

test("summarises the whole sample and lists only the stars asked for", async () => {
  const { result } = await run({ stars: "1-2" }, () =>
    feedOf([
      rated(1, 5, "2.1"),
      rated(2, 1, "2.1"),
      rated(3, 2, "2.0"),
      rated(4, 4, "2.0"),
    ]),
  );
  assert.deepEqual(result.sample, {
    reviews: 4,
    newest: "2026-12-20",
    oldest: "2026-12-20",
    averageStars: 3,
    stars: { 5: 1, 4: 1, 3: 0, 2: 1, 1: 1 },
  });
  assert.deepEqual(result.versions, [
    { version: "2.1", reviews: 2, averageStars: 3 },
    { version: "2.0", reviews: 2, averageStars: 3 },
  ]);
  assert.deepEqual(
    result.reviews.map(({ number }) => number),
    [2, 3],
  );
});

test("counts the reviews behind each common term", async () => {
  const { result } = await run({}, () =>
    feedOf([
      rated(1, 1, "2.1", "The home screen widget is broken with the update"),
      rated(2, 2, "2.1", "Your home screen widget, widget, widget shows this"),
      rated(3, 5, "2.1", "I love the home screen widget and that is it"),
      rated(4, 5, "2.1", "The garden habit app is great"),
    ]),
  );
  const terms = new Map(result.commonTerms.map((term) => [term.term, term]));
  assert.deepEqual(terms.get("home screen"), {
    term: "home screen",
    reviews: 3,
    oneOrTwoStars: 2,
  });
  assert.equal(terms.get("screen widget").reviews, 3);
  assert.equal(terms.has("widget"), false);
  assert.equal(terms.has("habit"), false);
});

test("keeps a word that more reviews use than its longer phrase", async () => {
  const { result } = await run({}, () =>
    feedOf([
      rated(1, 1, "2.1", "The home screen widget of this habit app is broken"),
      rated(2, 2, "2.1", "Your habit widget on the home screen widget page"),
      rated(3, 5, "2.1", "I love the habit list and the home screen widget"),
      rated(4, 5, "2.1", "The widget is great and that is it"),
    ]),
  );
  const terms = new Map(result.commonTerms.map((term) => [term.term, term]));
  assert.equal(terms.get("widget").reviews, 4);
  assert.equal(terms.get("screen widget").reviews, 3);
  assert.equal(terms.has("habit"), false);
});

test("leaves common terms out for text that is not English", async () => {
  const text = "Der Kalender ist kaputt und zeigt nichts an";
  const { result } = await run({}, () =>
    feedOf([1, 2, 3].map((id) => rated(id, 1, "2.1", text))),
  );
  assert.deepEqual(result.commonTerms, []);
});

test("leaves out words that say nothing about the app", async () => {
  const { result } = await run({}, () =>
    feedOf(
      [1, 2, 3].map((id) =>
        rated(
          id,
          5,
          "2.1",
          "I'm just loving the reminders, really good and great",
        ),
      ),
    ),
  );
  const terms = result.commonTerms.map(({ term }) => term);
  assert.deepEqual(terms, ["reminders"]);
});

test("counts informal English without articles", async () => {
  const text = "Fun game but why is there an ad after each level";
  const { result } = await run({}, () =>
    feedOf([1, 2, 3].map((id) => rated(id, 2, "2.1", text))),
  );
  assert.ok(result.commonTerms.some(({ term }) => term === "level"));
});

test("ignores other languages among English reviews", async () => {
  const english = "The sync with your calendar is broken and that is sad";
  const french = "Le calendrier est cassé depuis la dernière mise à jour";
  const mostly = (first, second) => () =>
    feedOf([
      ...[1, 2, 3, 4, 5].map((id) => rated(id, 1, "2.1", first)),
      ...[6, 7, 8].map((id) => rated(id, 1, "2.1", second)),
    ]);
  const inEnglish = await run({}, mostly(english, french));
  const terms = inEnglish.result.commonTerms.map(({ term }) => term);
  assert.ok(terms.includes("sync"));
  assert.ok(!terms.includes("calendrier"));
  const inFrench = await run({}, mostly(french, english));
  assert.deepEqual(inFrench.result.commonTerms, []);
});

test("counts short reviews that hold no telling English word", async () => {
  const { result } = await run({}, () =>
    feedOf([
      ...[1, 2, 3].map((id) => rated(id, 1, "2.1", "Widget keeps crashing")),
      rated(4, 1, "2.1", "The app is slow and that makes your day worse"),
    ]),
  );
  assert.ok(result.commonTerms.some(({ term }) => term === "widget keeps"));
});

test("shortens a very long review", async () => {
  const { result } = await run({}, () =>
    feedOf([rated(1, 3, "2.1", "word ".repeat(400))]),
  );
  assert.ok(result.reviews[0].text.length <= 501);
  assert.ok(result.reviews[0].text.endsWith("…"));
});

test("rejects bad page counts and star ranges", async () => {
  const usage = hasCode("usage");
  for (const values of [
    { pages: "0" },
    { pages: "11" },
    { pages: "two" },
    { stars: "0" },
    { stars: "3-1" },
    { stars: "1-6" },
    { stars: "bad" },
  ]) {
    await assert.rejects(
      run(values, () => assert.fail()),
      usage,
      JSON.stringify(values),
    );
  }
});
