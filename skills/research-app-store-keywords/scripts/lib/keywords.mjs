import { usageError } from "./errors.mjs";
import { parseTerms, wordKey, wordsOf } from "./words.mjs";

export const topAppsCount = 10;
const maxKeywords = 30;
const defaultCountry = "us";
const countryShape = /^[a-z]{2}$/;
const skippedFailures = new Set([
  "rate_limited",
  "unavailable",
  "invalid_request",
]);

export const parseKeywords = (text) => {
  const keywords = parseTerms(text);
  if (keywords.length === 0) {
    throw usageError('Pass --keywords "first keyword,second keyword".');
  }
  if (keywords.length > maxKeywords) {
    throw usageError(
      `${keywords.length} keywords given. Check at most ${maxKeywords} at a time, because Apple limits requests.`,
    );
  }
  return keywords;
};

export const parseCountry = (value, fallback = defaultCountry) => {
  const country = (value ?? fallback).trim().toLowerCase();
  if (country === "uk") {
    throw usageError("The United Kingdom storefront is gb, not uk.");
  }
  if (!countryShape.test(country)) {
    throw usageError(
      `"${country}" is not a two letter country code such as us, gb or de.`,
    );
  }
  return country;
};

const searchOrFailure = async (client, keyword, { country, isIpadOnly }) => {
  try {
    const apps = await client.search(keyword, country, { isIpadOnly });
    return { keyword, apps };
  } catch (error) {
    if (!skippedFailures.has(error.code)) throw error;
    return { keyword, failure: error.code, error };
  }
};

export const searchKeywords = async (
  client,
  { keywords, country, isIpadOnly = false, report = () => {} },
) => {
  const searches = [];
  for (const keyword of keywords) {
    const isLimited = searches.at(-1)?.failure === "rate_limited";
    searches.push(
      isLimited
        ? { ...searches.at(-1), keyword }
        : await searchOrFailure(client, keyword, { country, isIpadOnly }),
    );
    report(`${searches.length} of ${keywords.length} keywords done`);
  }
  if (searches.every(({ failure }) => failure)) throw searches[0].error;
  return searches;
};

export const uncheckedResult = ({ keyword, failure }) => ({
  keyword,
  status: "not_checked",
  reason: failure,
});

export const isComplete = (searches) =>
  searches.every(({ failure }) => !failure);

export const positionOf = (apps, id) => {
  const index = apps.findIndex((app) => app.id === id);
  return index === -1 ? null : index + 1;
};

export const isLooseMatch = (keyword, apps) => {
  const words = wordsOf(keyword);
  const mentionsKeyword = ({ name, description }) => {
    const text = wordKey(`${name}${description}`);
    return words.some((word) => text.includes(word));
  };
  return apps.length > 0 && !apps.slice(0, topAppsCount).some(mentionsKeyword);
};
