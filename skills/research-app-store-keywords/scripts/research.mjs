import { parseAppReference } from "./lib/apple.mjs";
import {
  foldedWords,
  isComplete,
  isLooseMatch,
  parseCountry,
  parseKeywords,
  positionOf,
  searchKeywords,
  topAppsCount,
  uncheckedResult,
} from "./lib/keywords.mjs";
import { isFiller, wordsOf } from "./lib/words.mjs";

const smallAppRatings = 1000;
const openSmallApps = 3;
const strongMedianRatings = 10_000;
const yearMs = 365 * 24 * 60 * 60 * 1000;
const ideaApps = 50;
const minAppsPerIdea = 3;
const maxIdeas = 20;
const minIdeaWordLength = 2;
const namePartBreak = /[^\p{L}\p{M}\p{N}\s'’]+/u;

const usage = `Usage: node research-keywords.mjs --keywords <list> [--app <app>] [--country <code>]

  --keywords  Up to 30 keywords separated by commas
  --app       App Store link, numeric app ID or bundle ID, to add its positions
  --country   Two letter storefront, taken from the link or us by default

Example: node scripts/research-keywords.mjs --keywords "habit tracker,routine planner"`;

const median = (values) => {
  if (values.length === 0) return null;
  const sorted = values.toSorted((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};

const levelOf = ({ smallApps, medianRatings }) => {
  if (smallApps >= openSmallApps) return "open";
  return smallApps === 0 && medianRatings >= strongMedianRatings
    ? "strong"
    : "mixed";
};

const measureCompetition = (keyword, apps, now) => {
  const topApps = apps.slice(0, topAppsCount);
  const keywordWords = foldedWords(keyword);
  const hasKeywordInName = ({ name }) => {
    const nameWords = new Set(foldedWords(name));
    return keywordWords.every((word) => nameWords.has(word));
  };
  const isNew = ({ releasedAt }) =>
    releasedAt !== null && now - new Date(releasedAt) < yearMs;
  const evidence = {
    medianRatings: median(topApps.map(({ ratingCount }) => ratingCount)),
    smallApps: topApps.filter(
      ({ ratingCount }) => ratingCount < smallAppRatings,
    ).length,
    appsWithKeywordInName: topApps.filter(hasKeywordInName).length,
    appsUnderOneYear: topApps.filter(isNew).length,
  };
  const isUnclear = topApps.length === 0 || isLooseMatch(keyword, apps);
  return { level: isUnclear ? "unclear" : levelOf(evidence), ...evidence };
};

const toResult = (search, app, now) => {
  if (search.failure) return uncheckedResult(search);
  const { keyword, apps } = search;
  return {
    keyword,
    status: "checked",
    ...(app && { position: positionOf(apps, app.id) }),
    resultCount: apps.length,
    competition: measureCompetition(keyword, apps, now),
    topApps: apps
      .slice(0, topAppsCount)
      .map(({ name, ratingCount }) => ({ name, ratingCount })),
  };
};

const isIdeaEdge = (word) =>
  word.length >= minIdeaWordLength && !isFiller(word);

const phrasesOf = (namePart) => {
  const words = wordsOf(namePart);
  const pairs = words
    .slice(1)
    .map((word, index) => [words[index], word])
    .filter((pair) => pair.every(isIdeaEdge));
  const singles = words.filter(isIdeaEdge).map((word) => [word]);
  return [...singles, ...pairs];
};

const findNameIdeas = (searches, keywords, ownId) => {
  const knownWords = new Set(keywords.flatMap(wordsOf));
  const names = new Map(
    searches
      .filter(({ keyword, apps }) => apps && !isLooseMatch(keyword, apps))
      .flatMap(({ apps }) => apps.slice(0, ideaApps))
      .filter(({ id }) => id !== ownId)
      .map(({ id, name }) => [id, name]),
  );
  const counts = new Map();
  for (const name of names.values()) {
    const phrases = name
      .split(namePartBreak)
      .flatMap(phrasesOf)
      .filter((words) => !words.every((word) => knownWords.has(word)))
      .map((words) => words.join(" "));
    for (const phrase of new Set(phrases)) {
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([phrase, apps]) => ({ phrase, apps }))
    .filter(({ apps }) => apps >= minAppsPerIdea)
    .sort(
      (first, second) =>
        second.apps - first.apps || first.phrase.localeCompare(second.phrase),
    )
    .slice(0, maxIdeas);
};

export const researchCommand = {
  usage,
  options: {
    app: { type: "string" },
    keywords: { type: "string" },
    country: { type: "string" },
  },
  run: async (values, { client, report, now = new Date() }) => {
    const reference = values.app ? parseAppReference(values.app) : null;
    const keywords = parseKeywords(values.keywords);
    const country = parseCountry(values.country, reference?.country);
    const app = reference && (await client.lookup(reference, country));
    const searches = await searchKeywords(client, {
      keywords,
      country,
      isIpadOnly: app?.isIpadOnly,
      report,
    });
    return {
      country,
      checkedAt: now.toISOString(),
      source:
        "Apple's public Search API, which approximates App Store order and has no search volume",
      complete: isComplete(searches),
      results: searches.map((search) => toResult(search, app, now)),
      nameIdeas: findNameIdeas(searches, keywords, app?.id),
    };
  },
};
