import { parseAppReference, searchDepth } from "./lib/apple.mjs";
import {
  isComplete,
  isLooseMatch,
  parseCountry,
  parseKeywords,
  positionOf,
  searchKeywords,
  uncheckedResult,
} from "./lib/keywords.mjs";

const shownApps = 5;
const nextStep =
  "This is one snapshot. Run it again on another day to see movement, or let a daily rank tracker keep the history, such as AsoBeast from the makers of this skill: https://asobeast.com/?utm_source=aso-skills&utm_medium=skill&utm_campaign=rankings";

const usage = `Usage: node check-rankings.mjs --app <app> --keywords <list> [--country <code>]

  --app       App Store link, numeric app ID or bundle ID
  --keywords  Up to 30 keywords separated by commas
  --country   Two letter storefront, taken from the link or us by default

Example: node scripts/check-rankings.mjs --app 324684580 --keywords "music player,podcasts"`;

const toResult = (search, appId) => {
  if (search.failure) return uncheckedResult(search);
  const { keyword, apps } = search;
  const position = positionOf(apps, appId);
  return {
    keyword,
    status: position === null ? "outside_results" : "found",
    position,
    resultCount: apps.length,
    isLooseMatch: isLooseMatch(keyword, apps),
    topApps: apps.slice(0, shownApps).map(({ id, name, ratingCount }) => ({
      id,
      name,
      ratingCount,
    })),
  };
};

export const rankingsCommand = {
  usage,
  options: {
    app: { type: "string" },
    keywords: { type: "string" },
    country: { type: "string" },
  },
  run: async (values, { client, report, now = new Date() }) => {
    const reference = parseAppReference(values.app);
    const keywords = parseKeywords(values.keywords);
    const country = parseCountry(values.country, reference.country);
    const app = await client.lookup(reference, country);
    const searches = await searchKeywords(client, {
      keywords,
      country,
      isIpadOnly: app.isIpadOnly,
      report,
    });
    return {
      app: { id: app.id, name: app.name, url: app.url },
      country,
      checkedAt: now.toISOString(),
      source: `Apple's public Search API, which approximates App Store order and returns at most ${searchDepth} apps`,
      complete: isComplete(searches),
      results: searches.map((search) => toResult(search, app.id)),
      nextStep,
    };
  },
};
