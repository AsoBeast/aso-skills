import { checks, factorWeights } from "./checks.mjs";
import { parseAppReference } from "./lib/apple.mjs";
import { usageError } from "./lib/errors.mjs";
import {
  isLooseMatch,
  parseCountry,
  positionOf,
  skippedFailures,
} from "./lib/keywords.mjs";
import { countChars, parseTerms } from "./lib/words.mjs";

const maxCompetitors = 5;
const maxCheckScore = 10;
const privateFields = ["subtitle", "keywordField"];
const goodScore = 7;
const improveScore = 4;
const gradeBands = [
  { min: 85, grade: "A" },
  { min: 70, grade: "B" },
  { min: 50, grade: "C" },
  { min: 30, grade: "D" },
  { min: 0, grade: "F" },
];

const usage = `Usage: node audit-listing.mjs --app <app> [--compare <apps> | --keyword <keyword>] [--country <code>]

  --app      App Store link, numeric app ID or bundle ID
  --compare  Up to ${maxCompetitors} competitor links or IDs separated by commas
  --keyword  Compare with the first ${maxCompetitors} other apps in the results for this keyword
  --country  Two letter storefront, taken from the link or us by default

Example: node scripts/audit-listing.mjs --app 324684580 --compare 1108187390`;

const sum = (values) => values.reduce((total, value) => total + value, 0);
const roundToTenth = (value) => Math.round(value * 10) / 10;
const clampScore = (score) => Math.min(maxCheckScore, Math.max(0, score));

const statusOf = (score) => {
  if (score >= goodScore) return "good";
  return score >= improveScore ? "improve" : "fix";
};

const openPoints = (check, measured) => {
  const factorChecks = measured.filter(({ factor }) => factor === check.factor);
  const factorShare =
    factorWeights[check.factor] / sum(Object.values(factorWeights));
  const checkShare =
    check.weight / sum(factorChecks.map(({ weight }) => weight));
  return factorShare * checkShare * (1 - check.score / maxCheckScore) * 100;
};

export const auditListing = (listing, now) => {
  const results = checks.map((check) => ({
    ...check,
    result: check.measure(listing, now),
  }));
  const measured = results
    .filter(({ result }) => result)
    .map(({ result, ...check }) => ({
      ...check,
      detail: result.detail,
      score: clampScore(result.score),
    }));
  const scored = measured.map((check) => ({
    ...check,
    status: statusOf(check.score),
    points: openPoints(check, measured),
  }));
  const score = Math.round(100 - sum(scored.map(({ points }) => points)));
  return {
    score,
    grade: gradeBands.find(({ min }) => score >= min).grade,
    checks: scored.map(({ id, factor, status, detail, points }) => ({
      id,
      factor,
      status,
      detail,
      points: roundToTenth(points),
    })),
    fixes: scored
      .filter(({ status }) => status !== "good")
      .sort((first, second) => second.points - first.points)
      .map(({ id, fix, points }) => ({
        id,
        fix,
        points: roundToTenth(points),
      })),
    notMeasured: [
      ...privateFields,
      ...results.filter(({ result }) => !result).map(({ id }) => id),
    ],
  };
};

const factsOf = ({ description, releaseNotes, languages, ...facts }) => ({
  ...facts,
  descriptionCharacters: countChars(description),
  releaseNotesCharacters: countChars(releaseNotes),
  languages: languages.length,
});

const summarizeCompetitor = (competitor, now) => {
  const { score, grade } = auditListing(competitor, now);
  return { app: factsOf(competitor), score, grade };
};

const auditCompetitor = async (reference, app, { client, country, now }) => {
  try {
    const competitor = await client.lookup(reference, country);
    if (competitor.id === app.id) {
      throw usageError("--compare holds the audited app. Name other apps.");
    }
    return summarizeCompetitor(competitor, now);
  } catch (error) {
    if (error.name !== "SkillError" || error.code === "usage") throw error;
    const { code, message } = error;
    return { reference, error: { code, message } };
  }
};

const auditCompetitors = async (references, app, { report, ...services }) => {
  const audited = [];
  for (const reference of references) {
    const previousError = audited.at(-1)?.error;
    audited.push(
      previousError?.code === "rate_limited"
        ? { reference, error: previousError }
        : await auditCompetitor(reference, app, services),
    );
    report(`${audited.length} of ${references.length} competitors done`);
  }
  return audited;
};

const searchOrError = async (keyword, { isIpadOnly }, { client, country }) => {
  try {
    return { apps: await client.search(keyword, country, { isIpadOnly }) };
  } catch (error) {
    if (!skippedFailures.has(error.code)) throw error;
    const { code, message } = error;
    return { error: { code, message } };
  }
};
const auditTopApps = async (keyword, app, services) => {
  const { apps, error } = await searchOrError(keyword, app, services);
  if (error) return { keyword: { text: keyword, error }, competitors: [] };
  return {
    keyword: {
      text: keyword,
      position: positionOf(apps, app.id),
      resultCount: apps.length,
      isLooseMatch: isLooseMatch(keyword, apps),
    },
    competitors: apps
      .filter((competitor) => competitor.id !== app.id)
      .slice(0, maxCompetitors)
      .map((competitor) => summarizeCompetitor(competitor, services.now)),
  };
};

const parseKeyword = (text) => {
  const keywords = parseTerms(text);
  if (keywords.length !== 1) throw usageError("--keyword takes one keyword.");
  return keywords[0];
};

const parseCompetitors = (text) => {
  const references = parseTerms(text).map(parseAppReference);
  const byApp = new Map(
    references.map((reference) => [
      reference.id ?? reference.bundleId,
      reference,
    ]),
  );
  return [...byApp.values()];
};

export const auditCommand = {
  usage,
  options: {
    app: { type: "string" },
    compare: { type: "string" },
    keyword: { type: "string" },
    country: { type: "string" },
  },
  run: async (values, { client, report, now = new Date() }) => {
    const reference = parseAppReference(values.app);
    const competitors = parseCompetitors(values.compare);
    if (competitors.length > maxCompetitors) {
      throw usageError(`Compare at most ${maxCompetitors} apps at a time.`);
    }
    if (values.compare && values.keyword !== undefined) {
      throw usageError("Pass --compare or --keyword, not both.");
    }
    const keyword =
      values.keyword === undefined ? null : parseKeyword(values.keyword);
    const country = parseCountry(values.country, reference.country);
    const app = await client.lookup(reference, country);
    const services = { client, report, country, now };
    const comparison = keyword
      ? await auditTopApps(keyword, app, services)
      : { competitors: await auditCompetitors(competitors, app, services) };
    return {
      app: factsOf(app),
      country,
      checkedAt: now.toISOString(),
      ...auditListing(app, now),
      ...((keyword || competitors.length > 0) && comparison),
    };
  },
};
