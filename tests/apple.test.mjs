import assert from "node:assert/strict";
import { test } from "node:test";
import { createAppleClient, parseAppReference } from "../src/apple.mjs";
import {
  appRecord,
  appleResults,
  fakeClock,
  fakeFetch,
  jsonResponse,
} from "./fakes.mjs";

const clientWith = (...replies) => {
  const { fetch, urls } = fakeFetch(...replies);
  const clock = fakeClock();
  return { client: createAppleClient({ fetch, ...clock }), urls, clock };
};

const hasCode = (code) => (error) => error.code === code;

test("reads an app from a link, an id, an id prefix and a bundle id", () => {
  assert.deepEqual(
    parseAppReference("https://apps.apple.com/de/app/spotify/id324684580?l=en"),
    { id: "324684580", country: "de" },
  );
  assert.deepEqual(parseAppReference("apps.apple.com/app/id324684580"), {
    id: "324684580",
  });
  assert.deepEqual(parseAppReference(" 324684580 "), { id: "324684580" });
  assert.deepEqual(parseAppReference("id324684580"), { id: "324684580" });
  assert.deepEqual(parseAppReference("com.spotify.client"), {
    bundleId: "com.spotify.client",
  });
});

test("rejects names, empty input, Google Play and developer links", () => {
  const usage = hasCode("usage");
  for (const input of [
    "Spotify",
    "",
    "0",
    "https://play.google.com/store/apps/details?id=com.spotify.music",
    "https://apps.apple.com/us/developer/spotify/id324684583",
    "https://example.com/app/id324684580",
    "https://[broken",
  ]) {
    assert.throws(() => parseAppReference(input), usage, input);
  }
});

test("looks an app up by bundle id in one storefront", async () => {
  const { client, urls } = clientWith(() => appleResults([appRecord()]));
  const app = await client.lookup({ bundleId: "com.garden.habit" }, "de");
  assert.equal(app.id, "1");
  assert.equal(app.url, "https://apps.apple.com/us/app/habit-garden/id1");
  assert.equal(urls[0].searchParams.get("bundleId"), "com.garden.habit");
  assert.equal(urls[0].searchParams.get("country"), "de");
});

test("asks again past Apple's cache before calling an app missing", async () => {
  const { client, urls } = clientWith(
    () => appleResults([]),
    () => appleResults([appRecord()]),
  );
  assert.equal((await client.lookup({ id: "1" }, "us")).id, "1");
  assert.equal(urls.length, 2);
  assert.ok(urls[1].searchParams.has("nonce"));
});

test("reports an app that the storefront does not sell", async () => {
  const { client } = clientWith(() => appleResults([]));
  await assert.rejects(
    client.lookup({ id: "1" }, "us"),
    hasCode("app_not_found"),
  );
});

test("refuses Mac apps, podcasts and developer accounts", async () => {
  for (const record of [
    appRecord({ kind: "mac-software" }),
    { wrapperType: "track", kind: "podcast", trackId: 1 },
    { wrapperType: "artist", artistName: "Spotify" },
  ]) {
    const { client } = clientWith(() => appleResults([record]));
    await assert.rejects(
      client.lookup({ id: "1" }, "us"),
      hasCode("unsupported_app"),
    );
  }
});

test("searches the iPad store for an app that runs only on iPad", async () => {
  const { client, urls } = clientWith(() => appleResults([appRecord()]));
  await client.search("draw", "us", { isIpadOnly: true });
  await client.search("draw", "us");
  assert.equal(urls[0].searchParams.get("entity"), "iPadSoftware");
  assert.equal(urls[1].searchParams.get("entity"), "software");
});

test("keeps three seconds between requests", async () => {
  const { client, clock } = clientWith(() => appleResults([appRecord()]));
  await client.search("one", "us");
  await client.search("two", "us");
  assert.ok(clock.now() >= 3000);
});

test("waits once after a rate limit, then gives up", async () => {
  const recovered = clientWith(
    () => jsonResponse({}, 403),
    () => appleResults([appRecord()]),
  );
  assert.equal((await recovered.client.search("one", "us")).length, 1);
  assert.ok(Math.max(...recovered.clock.waits) >= 15_000);
  const blocked = clientWith(() => jsonResponse({}, 429));
  await assert.rejects(
    blocked.client.search("one", "us"),
    hasCode("rate_limited"),
  );
  assert.equal(blocked.urls.length, 2);
});

test("tells an unknown storefront from another rejected request", async () => {
  const reject = (key) => () =>
    jsonResponse(
      { errorMessage: `Invalid value(s) for key(s): [${key}]` },
      400,
    );
  const country = clientWith(reject("country"));
  await assert.rejects(
    country.client.search("one", "zz"),
    hasCode("invalid_country"),
  );
  assert.equal(country.urls.length, 1);
  await assert.rejects(
    clientWith(reject("term")).client.search("one", "us"),
    hasCode("invalid_request"),
  );
});

test("reports a network failure, a server error and a broken body", async () => {
  const replies = [
    () => Promise.reject(new TypeError("fetch failed")),
    () => jsonResponse({}, 503),
    () => new Response("<html>"),
    () => jsonResponse({ resultCount: 1 }),
    () => jsonResponse(null),
  ];
  for (const reply of replies) {
    await assert.rejects(
      clientWith(reply).client.search("one", "us"),
      hasCode("unavailable"),
    );
  }
});

test("fills missing fields with empty values", async () => {
  const { client } = clientWith(() =>
    appleResults([
      { wrapperType: "software", kind: "software", trackId: 7, trackName: "X" },
    ]),
  );
  const app = await client.lookup({ id: "7" }, "us");
  assert.equal(app.ratingCount, 0);
  assert.equal(app.description, "");
  assert.equal(app.updatedAt, null);
  assert.deepEqual(app.languages, []);
  assert.equal(app.isIpadOnly, false);
});

test("keeps ZH twice, for Simplified and Traditional Chinese", async () => {
  const { client } = clientWith(() =>
    appleResults([appRecord({ languageCodesISO2A: ["ZH", "ZH", "EN"] })]),
  );
  const { languages } = await client.lookup({ id: "1" }, "us");
  assert.deepEqual(languages, ["ZH", "ZH", "EN"]);
});

test("links the icon and the screenshots that search results show", async () => {
  const lookup = async (overrides) => {
    const { client } = clientWith(() => appleResults([appRecord(overrides)]));
    return client.lookup({ id: "1" }, "us");
  };
  const app = await lookup({
    artworkUrl512: "icon",
    screenshotUrls: ["a", "b", "c", "d"],
  });
  assert.equal(app.iconUrl, "icon");
  assert.deepEqual(app.firstScreenshotUrls, ["a", "b", "c"]);
  const ipadApp = await lookup({
    screenshotUrls: [],
    ipadScreenshotUrls: ["x"],
  });
  assert.deepEqual(ipadApp.firstScreenshotUrls, ["x"]);
});
