import { parseAppReference } from "./lib/apple.mjs";
import { usageError } from "./lib/errors.mjs";
import { parseCountry, skippedFailures } from "./lib/keywords.mjs";
import { isFiller, phrasesOf, shorten, wordsOf } from "./lib/words.mjs";

const maxPages = 10;
const defaultPages = 4;
const starRange = /^([1-5])(?:-([1-5]))?$/;
const allStars = [5, 4, 3, 2, 1];
const lowStars = 2;
const shownTextChars = 500;
const shownVersions = 10;
const minReviewsPerTerm = 3;
const maxTerms = 20;
const minTellingWords = 8;
const englishFillerShare = 0.25;
const emptyWords = new Set(
  `
  absolutely actually almost also always amazing another anything awesome
  back bad cant come couldnt day days didnt doesnt dont even ever every
  everything far find first give go going gonna good got great hate helpful
  helps hes honestly id ill im isnt ive just keep know last let like liked
  literally lot love loved loving made make makes many maybe much need needs
  never nice nothing now ok okay one ones people perfect please pretty put
  quite really recommend review say see seems shes since something star stars
  still super sure thank thanks thats theres thing things think though time
  times totally tried try trying two use used user users uses using want wanted
  wants wasnt way well wish wont work working works worst wouldnt wow year
  years yes yet youre
  `
    .trim()
    .split(/\s+/),
);
const nextStep =
  "Apple's feed holds only the newest reviews. A tool that saves them every day keeps the history, such as AsoBeast from the makers of this skill: https://asobeast.com/?utm_source=aso-skills&utm_medium=skill&utm_campaign=reviews";

const usage = `Usage: node read-reviews.mjs --app <app> [--country <code>] [--pages <number>] [--stars <range>]

  --app      App Store link, numeric app ID or bundle ID
  --country  Two letter storefront, taken from the link or us by default
  --pages    Pages of 50 reviews to read, ${defaultPages} by default and at most ${maxPages}
  --stars    List only reviews with these stars, such as 1-3 or 5

Example: node scripts/read-reviews.mjs --app 324684580 --country us --stars 1-2`;

const pagesFrom = (first, last) =>
  Array.from({ length: last - first + 1 }, (_, index) => first + index);

const readPageOrReason = async (feed, address) => {
  try {
    const found = await feed.readPage(address);
    return found.reviews.length > 0 ? found : { reason: "empty_page" };
  } catch (error) {
    if (address.page === 1 || !skippedFailures.has(error.code)) throw error;
    return { reason: error.code };
  }
};

const collectReviews = async (feed, { id, country, pages, report }) => {
  const byId = new Map();
  const result = (pagesMissing = [], missingReason = null) => ({
    reviews: [...byId.values()],
    pagesMissing,
    missingReason,
  });
  for (const page of pagesFrom(1, pages)) {
    const address = { id, country, page };
    const { reviews, isFull, reason } = await readPageOrReason(feed, address);
    if (reason) return result(pagesFrom(page, pages), reason);
    for (const review of reviews) byId.set(review.id, review);
    report(`Page ${page} of ${pages}: ${reviews.length} reviews`);
    if (!isFull) break;
  }
  return result();
};

const averageStars = (reviews) => {
  if (reviews.length === 0) return null;
  const total = reviews.reduce((sum, { stars }) => sum + stars, 0);
  return Math.round((total / reviews.length) * 100) / 100;
};

const summarize = (reviews) => {
  const dates = reviews
    .map(({ date }) => date)
    .filter(Boolean)
    .sort();
  return {
    reviews: reviews.length,
    newest: dates.at(-1) ?? null,
    oldest: dates[0] ?? null,
    averageStars: averageStars(reviews),
    stars: Object.fromEntries(
      allStars.map((stars) => [
        stars,
        reviews.filter((review) => review.stars === stars).length,
      ]),
    ),
  };
};

const summarizeVersions = (reviews) =>
  [...Map.groupBy(reviews, ({ version }) => version)]
    .slice(0, shownVersions)
    .map(([version, group]) => ({
      version,
      reviews: group.length,
      averageStars: averageStars(group),
    }));

const fullText = ({ title, text }) => `${title}\n${text}`;

const countTerms = (reviews, ignoredWords) => {
  const counts = new Map();
  for (const review of reviews) {
    const terms = phrasesOf(fullText(review))
      .filter((words) => !words.some((word) => ignoredWords.has(word)))
      .map((words) => words.join(" "));
    for (const term of new Set(terms)) {
      const count = counts.get(term) ?? { term, reviews: 0, oneOrTwoStars: 0 };
      count.reviews += 1;
      if (review.stars <= lowStars) count.oneOrTwoStars += 1;
      counts.set(term, count);
    }
  }
  return [...counts.values()];
};

const isEnglish = (review) => {
  const words = wordsOf(fullText(review));
  return words.filter(isFiller).length >= words.length * englishFillerShare;
};

const findEnglish = (reviews) => {
  const isShort = (review) =>
    wordsOf(fullText(review)).length < minTellingWords;
  const [short, long] = [
    reviews.filter(isShort),
    reviews.filter((review) => !isShort(review)),
  ];
  const english = long.filter(isEnglish);
  return english.length * 2 > long.length ? [...short, ...english] : [];
};

const findCommonTerms = (reviews, appName) => {
  const common = countTerms(
    findEnglish(reviews),
    new Set([...emptyWords, ...wordsOf(appName)]),
  ).filter((count) => count.reviews >= minReviewsPerTerm);
  const isPartOfLonger = ({ term, reviews: count }) =>
    common.some(
      (other) =>
        other.term !== term &&
        other.reviews === count &&
        other.term.split(" ").includes(term),
    );
  return common
    .filter((count) => !isPartOfLonger(count))
    .sort((first, second) => second.reviews - first.reviews)
    .slice(0, maxTerms);
};

const parsePages = (text = String(defaultPages)) => {
  const pages = Number(text);
  if (!Number.isInteger(pages) || pages < 1 || pages > maxPages) {
    throw usageError(`--pages takes a whole number from 1 to ${maxPages}.`);
  }
  return pages;
};

const parseStars = (text = "1-5") => {
  const [, lowest, highest = lowest] = text.trim().match(starRange) ?? [];
  if (!lowest || lowest > highest) {
    throw usageError("--stars takes a number or a range such as 5 or 1-3.");
  }
  return { lowest: Number(lowest), highest: Number(highest) };
};

export const reviewsCommand = {
  usage,
  options: {
    app: { type: "string" },
    country: { type: "string" },
    pages: { type: "string" },
    stars: { type: "string" },
  },
  run: async (values, { client, feed, report, now = new Date() }) => {
    const reference = parseAppReference(values.app);
    const country = parseCountry(values.country, reference.country);
    const pages = parsePages(values.pages);
    const { lowest, highest } = parseStars(values.stars);
    const app = await client.lookup(reference, country);
    const { reviews, pagesMissing, missingReason } =
      app.ratingCount === 0
        ? { reviews: [], pagesMissing: [], missingReason: null }
        : await collectReviews(feed, { id: app.id, country, pages, report });
    return {
      app: { id: app.id, name: app.name, url: app.url },
      country,
      checkedAt: now.toISOString(),
      storeRating: { average: app.averageRating, count: app.ratingCount },
      complete: pagesMissing.length === 0,
      pagesMissing,
      missingReason,
      sample: summarize(reviews),
      versions: summarizeVersions(reviews),
      commonTerms: findCommonTerms(reviews, app.name),
      reviews: reviews
        .map(({ stars, version, date, title, text }, index) => ({
          number: index + 1,
          stars,
          version,
          date,
          title,
          text: shorten(text, shownTextChars),
        }))
        .filter(({ stars }) => stars >= lowest && stars <= highest),
      nextStep,
    };
  },
};
