import assert from "node:assert/strict";
import { test } from "node:test";
import { localizationsCommand } from "../skills/localize-app-store-listing/scripts/localizations.mjs";
import {
  localizationsOf,
  lookupLanguageOf,
} from "../skills/localize-app-store-listing/scripts/storefronts.mjs";
import { createAppleClient } from "../src/apple.mjs";
import {
  appRecord,
  appleResults,
  fakeClock,
  fakeFetch,
  jsonResponse,
} from "./fakes.mjs";

const run = async (values, reply) => {
  const { fetch, urls } = fakeFetch(reply);
  const client = createAppleClient({ fetch, ...fakeClock() });
  const result = await localizationsCommand.run(
    { app: "1", ...values },
    { client, report: () => {}, now: new Date("2026-12-24T10:00:00Z") },
  );
  return { result, urls };
};

const hasCode = (code) => (error) => error.code === code;

const english = appRecord();
const spanish = appRecord({
  trackName: "Jardín de Hábitos",
  description: "Crea hábitos que duran.\nMira tu racha crecer.",
});

test("knows which languages a storefront reads, the default first", () => {
  const locales = (country) =>
    localizationsOf(country).map(({ locale }) => locale);
  assert.deepEqual(locales("jp"), ["ja", "en-US"]);
  assert.deepEqual(locales("ch"), ["de", "en-GB", "fr", "it"]);
  assert.deepEqual(locales("fr"), ["fr", "en-GB"]);
  assert.equal(locales("us").length, 10);
  assert.deepEqual(localizationsOf("us")[0], {
    locale: "en-US",
    language: "English (U.S.)",
    isDefault: true,
  });
  assert.equal(localizationsOf("zz"), undefined);
});

test("turns a locale into the language code Apple's lookup accepts", () => {
  assert.equal(lookupLanguageOf("es-MX"), "es_mx");
  assert.equal(lookupLanguageOf("zh-Hans"), "zh_cn");
  assert.equal(lookupLanguageOf("no"), "no_no");
  assert.equal(lookupLanguageOf("de"), "de");
});

test("groups the languages of a storefront by the text they show", async () => {
  const { result, urls } = await run({ countries: "us" }, (url) =>
    appleResults([
      url.searchParams.get("lang") === "es_mx" ? spanish : english,
    ]),
  );
  assert.equal(urls.length, 10);
  assert.deepEqual(result.app.languages, ["EN", "DE"]);
  assert.equal(result.complete, true);
  const [us] = result.countries;
  assert.equal(us.status, "checked");
  assert.equal(us.ratingCount, 250);
  assert.equal(us.averageRating, 4.6);
  assert.equal(us.listings.length, 2);
  assert.equal(us.listings[0].locales.length, 9);
  assert.deepEqual(us.listings[1], {
    name: "Jardín de Hábitos",
    opening: "Crea hábitos que duran.",
    locales: [
      { locale: "es-MX", language: "Spanish (Mexico)", isDefault: false },
    ],
  });
});

test("treats a changed description under the same name as its own text", async () => {
  const { result } = await run({ countries: "jp" }, (url) =>
    appleResults([
      url.searchParams.get("lang") === "ja"
        ? appRecord({ description: "毎日の習慣を育てる。" })
        : english,
    ]),
  );
  assert.equal(result.countries[0].listings.length, 2);
});

test("takes the country from the link and falls back to us", async () => {
  const reply = () => appleResults([english]);
  const fromLink = await run(
    { app: "https://apps.apple.com/jp/app/id1" },
    reply,
  );
  assert.equal(fromLink.result.countries[0].country, "jp");
  const fallback = await run({}, reply);
  assert.equal(fallback.result.countries[0].country, "us");
});

test("reports a country where the app is not sold and checks the others", async () => {
  const { result, urls } = await run({ countries: "cn,jp,CN" }, (url) =>
    appleResults(url.searchParams.get("country") === "cn" ? [] : [english]),
  );
  assert.deepEqual(result.countries[0], { country: "cn", status: "not_sold" });
  assert.equal(result.countries[1].status, "checked");
  assert.equal(result.countries.length, 2);
  assert.equal(result.complete, true);
  assert.equal(urls.length, 4);
});

test("fails when no country sells the app", async () => {
  await assert.rejects(
    run({ countries: "cn,jp" }, () => appleResults([])),
    hasCode("app_not_found"),
  );
});

test("names the languages it could not check", async () => {
  const { result } = await run({ countries: "jp" }, (url) =>
    url.searchParams.get("lang") === "en_us"
      ? jsonResponse({}, 503)
      : appleResults([english]),
  );
  assert.equal(result.complete, false);
  assert.deepEqual(result.countries[0].notChecked, [
    { locale: "en-US", reason: "unavailable" },
  ]);
  assert.equal(result.countries[0].listings.length, 1);
});

test("keeps a country when only one of its languages finds no app", async () => {
  const { result } = await run({ countries: "jp" }, (url) =>
    appleResults(url.searchParams.get("lang") === "en_us" ? [] : [english]),
  );
  assert.equal(result.countries[0].status, "checked");
  assert.deepEqual(result.countries[0].notChecked, [
    { locale: "en-US", reason: "app_not_found" },
  ]);
});

test("names the rate limit when no country could be read", async () => {
  const answer = (url) =>
    url.searchParams.get("country") === "jp"
      ? appleResults([])
      : new Response("", { status: 429 });
  await assert.rejects(
    run({ countries: "jp,us" }, answer),
    (error) => error.code === "rate_limited",
  );
});

test("stops asking once Apple limits requests", async () => {
  let answered = false;
  const { result, urls } = await run({ countries: "ch,jp" }, () => {
    if (answered) return jsonResponse({}, 403);
    answered = true;
    return appleResults([english]);
  });
  assert.equal(urls.length, 3);
  assert.equal(result.complete, false);
  assert.deepEqual(result.countries[1], {
    country: "jp",
    status: "not_checked",
    reason: "rate_limited",
  });
});

test("fails when Apple answers nothing at all", async () => {
  await assert.rejects(
    run({ countries: "jp" }, () => jsonResponse({}, 403)),
    hasCode("rate_limited"),
  );
});

test("rejects unknown and too many countries before any request", async () => {
  const usage = hasCode("usage");
  const never = () => assert.fail();
  for (const countries of [
    "zz",
    "uk",
    "germany",
    "us,de,fr,it,es,jp,kr,cn,br,mx,ca",
  ]) {
    await assert.rejects(run({ countries }, never), usage, countries);
  }
});
