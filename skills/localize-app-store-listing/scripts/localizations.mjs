import { parseAppReference } from "./lib/apple.mjs";
import { usageError } from "./lib/errors.mjs";
import { parseCountry, skippedFailures } from "./lib/keywords.mjs";
import { openingOf, parseTerms } from "./lib/words.mjs";
import { localizationsOf, lookupLanguageOf } from "./storefronts.mjs";

const maxCountries = 10;
const notFound = "app_not_found";
const reportedFailures = new Set([...skippedFailures, notFound]);
const languageTable =
  "https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/";
const languageTableCheckedAt = "2026-12-24";

const usage = `Usage: node check-localizations.mjs --app <app> [--countries <codes>]

  --app        App Store link, numeric app ID or bundle ID
  --countries  Up to ${maxCountries} two letter storefronts separated by commas, taken from the link or us by default

Example: node scripts/check-localizations.mjs --app 324684580 --countries us,de,jp`;

const readListing = async (client, { reference, country, localization }) => {
  const language = lookupLanguageOf(localization.locale);
  try {
    const app = await client.lookup(reference, country, { language });
    return { localization, app };
  } catch (error) {
    if (!reportedFailures.has(error.code)) throw error;
    return { localization, error };
  }
};

const readListings = async (client, { reference, country, limitError }) => {
  const readings = [];
  let error = limitError;
  for (const localization of localizationsOf(country)) {
    const reading = error
      ? { localization, error }
      : await readListing(client, { reference, country, localization });
    if (reading.error?.code === "rate_limited") error = reading.error;
    readings.push(reading);
    if (readings[0].error?.code === notFound) break;
  }
  return readings;
};

const groupByText = (readings) => {
  const listings = new Map();
  for (const { localization, app } of readings) {
    const text = `${app.name}\n${app.description}`;
    const listing = listings.get(text) ?? {
      name: app.name,
      opening: openingOf(app.description),
      locales: [],
    };
    listing.locales.push(localization);
    listings.set(text, listing);
  }
  return [...listings.values()];
};

const summarize = (country, readings) => {
  const checked = readings.filter(({ app }) => app);
  const failed = readings.filter(({ error }) => error);
  if (checked.length === 0) {
    return {
      country,
      status: "not_checked",
      reason: failed[0].error.code,
    };
  }
  const [{ app }] = checked;
  return {
    country,
    status: "checked",
    ratingCount: app.ratingCount,
    averageRating: app.averageRating,
    listings: groupByText(checked),
    notChecked: failed.map(({ localization, error }) => ({
      locale: localization.locale,
      reason: error.code,
    })),
  };
};

const readCountries = async (client, { reference, countries, report }) => {
  const readingsByCountry = new Map();
  let limitError;
  for (const country of countries) {
    const readings = await readListings(client, {
      reference,
      country,
      limitError,
    });
    limitError = readings.find(
      ({ error }) => error?.code === "rate_limited",
    )?.error;
    readingsByCountry.set(country, readings);
    report(`${readingsByCountry.size} of ${countries.length} countries done`);
  }
  return readingsByCountry;
};

const mainError = (readings) => {
  const errors = readings.map(({ error }) => error);
  return errors.find(({ code }) => code !== notFound) ?? errors[0];
};

const toResult = ([country, readings]) =>
  readings[0].error?.code === notFound
    ? { country, status: "not_sold" }
    : summarize(country, readings);

const isComplete = ({ status, notChecked = [] }) =>
  status !== "not_checked" && notChecked.length === 0;

const parseCountries = (text, fallback) => {
  const codes = parseTerms(text).map((code) => parseCountry(code));
  const countries = codes.length > 0 ? codes : [parseCountry(fallback)];
  if (countries.length > maxCountries) {
    throw usageError(`Check at most ${maxCountries} countries at a time.`);
  }
  const unknown = countries.find((country) => !localizationsOf(country));
  if (unknown) throw usageError(`Apple lists no storefront "${unknown}".`);
  return countries;
};

export const localizationsCommand = {
  usage,
  options: {
    app: { type: "string" },
    countries: { type: "string" },
  },
  run: async (values, { client, report, now = new Date() }) => {
    const reference = parseAppReference(values.app);
    const countries = parseCountries(values.countries, reference.country);
    const readingsByCountry = await readCountries(client, {
      reference,
      countries,
      report,
    });
    const readings = [...readingsByCountry.values()].flat();
    const app = readings.find((reading) => reading.app)?.app;
    if (!app) throw mainError(readings);
    const results = [...readingsByCountry].map(toResult);
    return {
      app: {
        id: app.id,
        name: app.name,
        url: app.url,
        languages: app.languages,
      },
      checkedAt: now.toISOString(),
      languageTable,
      languageTableCheckedAt,
      complete: results.every(isComplete),
      countries: results,
    };
  },
};
