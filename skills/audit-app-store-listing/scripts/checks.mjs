import {
  contentWords,
  countBytes,
  countChars,
  isEnglish,
  openingOf,
} from "./lib/words.mjs";

const nameLimit = 30;
const nameFullChars = 27;
const namePartialChars = 20;
const maxScreenshots = 10;
const ipadScreenshotTarget = 3;
const goodRating = 4.5;
const fairRating = 4;
const maxRating = 5;
const ratingCountRange = { min: 10, max: 100_000 };
const releaseNotesMinBytes = 40;
const openingMinBytes = 25;
const dayMs = 24 * 60 * 60 * 1000;
const fullScore = 10;
const missingPatternScore = 4;

const screenshotBands = [
  { min: 8, score: 10 },
  { min: 6, score: 8 },
  { min: 5, score: 7 },
  { min: 3, score: 4 },
  { min: 1, score: 2 },
];
const updateBands = [
  { max: 30, score: 10 },
  { max: 60, score: 8 },
  { max: 90, score: 6 },
  { max: 180, score: 3 },
];
const languageBands = [
  { min: 10, score: 10 },
  { min: 5, score: 8 },
  { min: 2, score: 6 },
  { min: 1, score: 4 },
];

const trademarkSigns = /[™®]/g;
const welcomeOpening = /^welcome to\b/i;
const formatting = /[\n•‣▪·]/;
const callToAction =
  /(?:^|[.!?:•*]|-\s)\s*(?:download|try(?! to\b)|get started|sign up|start (?:now|today|free)|join|subscribe|install|upgrade|get the app)\b|\b(?:download|try|join|subscribe|install|start)(?: it)? (?:now|today)\b/im;
const praise =
  /\b(?:awards?|awarded|award-winning|(?:trusted|loved) by|featured (?:in|by|on)|as seen (?:in|on)|(?:top|best|highest)[- ]rated|app of the (?:day|week|year)|editors['’]? choice|number one)\b|#1\b/i;
const audienceSize =
  /(?:\b(?:millions|thousands|(?:one|\d[\d,.]*) ?(?:million|thousand|billion|[km]\b))|\d[\d,.]*\+|\b\d{1,3}(?:,\d{3})+)(?: (?!for\b|with\b)[\w'’-]+){0,4}? (?:users|players|people|customers|members|fans|families|downloads|ratings|reviews)\b/i;
const socialProof = new RegExp(`${praise.source}|${audienceSize.source}`, "i");
const genericReleaseNotes =
  /^(bug fixes|bug fixes and (performance )?improvements|minor (bug fixes|improvements)|performance improvements)[.!\s]*$/i;

const bandScore = (count, bands) =>
  bands.find(({ min }) => count >= min)?.score ?? 0;

const denseScript =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const denseCharacterWidth = 2;
const nameWidth = (name) =>
  [...name.normalize("NFC")].reduce(
    (width, character) =>
      width + (denseScript.test(character) ? denseCharacterWidth : 1),
    0,
  );
const nameLengthScore = (characters) => {
  if (characters >= nameFullChars) return fullScore;
  if (characters >= namePartialChars) return 7;
  return (characters / namePartialChars) * 7;
};

const repeatedWords = (text) => {
  const words = contentWords(text);
  return [
    ...new Set(words.filter((word, index) => words.indexOf(word) < index)),
  ];
};

const averageRatingScore = (average) => {
  if (average >= goodRating) {
    return 9 + (average - goodRating) / (maxRating - goodRating);
  }
  if (average >= fairRating) {
    return 5 + ((average - fairRating) / (goodRating - fairRating)) * 3;
  }
  return (average / fairRating) * 4;
};

const ratingCountScore = (count) => {
  if (count === 0) return 0;
  const { min, max } = ratingCountRange;
  return (Math.log10(count / min) / Math.log10(max / min)) * fullScore;
};

const openingScore = (description, opening) => {
  if (!description) return 0;
  if (welcomeOpening.test(description)) return 3;
  return countBytes(opening) < openingMinBytes ? 6 : fullScore;
};

const releaseNotesScore = (notes) => {
  if (!notes) return 0;
  const isThin =
    countBytes(notes) < releaseNotesMinBytes || genericReleaseNotes.test(notes);
  return isThin ? 5 : fullScore;
};

const englishPatternCheck = (pattern, found, missing) => (listing) => {
  if (!isEnglish(listing.description)) return null;
  const isFound = pattern.test(listing.description);
  return {
    score: isFound ? fullScore : missingPatternScore,
    detail: isFound ? found : missing,
  };
};

const shownScreenshots = ({ screenshots, ipadScreenshots }) =>
  screenshots || ipadScreenshots;

export const factorWeights = {
  name: 20,
  description: 5,
  screenshots: 15,
  ratings: 15,
  freshness: 5,
};

export const checks = [
  {
    id: "nameLength",
    factor: "name",
    weight: 2,
    fix: "Pair the brand with the phrase people search for, so the spare characters describe the app.",
    measure: ({ name }) => ({
      score: nameLengthScore(nameWidth(name)),
      detail: `${countChars(name)} of ${nameLimit} characters used`,
    }),
  },
  {
    id: "nameRepeats",
    factor: "name",
    weight: 2,
    fix: "Drop repeated words and ™ or ® signs, which use characters another keyword could have.",
    measure: ({ name }) => {
      const found = [
        ...repeatedWords(name),
        ...new Set(name.match(trademarkSigns)),
      ];
      return {
        score: Math.max(0, fullScore - 2 * found.length),
        detail: found.length
          ? `Repeated words or signs: ${found.join(", ")}`
          : "No repeated words or trademark signs",
      };
    },
  },
  {
    id: "descriptionOpening",
    factor: "description",
    weight: 2,
    fix: "Say what the app does for people in the first line, because only the opening shows before they tap more.",
    measure: ({ description }) => {
      const opening = openingOf(description);
      return {
        score: openingScore(description.trim(), opening),
        detail: opening ? `Opens with: ${opening}` : "The description is empty",
      };
    },
  },
  {
    id: "descriptionCallToAction",
    factor: "description",
    weight: 1,
    fix: "Close with one line that tells the reader what to do next.",
    measure: englishPatternCheck(
      callToAction,
      "Tells readers what to do next",
      "No call to action found",
    ),
  },
  {
    id: "descriptionSocialProof",
    factor: "description",
    weight: 1,
    fix: "Mention an award, a press quote or a user count that can be verified.",
    measure: englishPatternCheck(
      socialProof,
      "Mentions users, ratings, awards or press",
      "No ratings, user numbers, awards or press found",
    ),
  },
  {
    id: "descriptionFormatting",
    factor: "description",
    weight: 1,
    fix: "Split the description into a short paragraph and a list of main features.",
    measure: ({ description }) => {
      const isFormatted = formatting.test(description.trim());
      return {
        score: isFormatted ? fullScore : missingPatternScore,
        detail: isFormatted
          ? "Uses line breaks or bullets"
          : "No line breaks or bullets",
      };
    },
  },
  {
    id: "screenshots",
    factor: "screenshots",
    weight: 2,
    fix: "Show the main benefits in at least 8 screenshots, the strongest first, because the first ones appear in search results.",
    measure: (listing) =>
      shownScreenshots(listing) > 0
        ? {
            score: bandScore(shownScreenshots(listing), screenshotBands),
            detail: `${shownScreenshots(listing)} of ${maxScreenshots} screenshots`,
          }
        : null,
  },
  {
    id: "ipadScreenshots",
    factor: "screenshots",
    weight: 1,
    fix: `Upload at least ${ipadScreenshotTarget} iPad screenshots, because the app also runs on iPad.`,
    measure: ({ isUniversal, screenshots, ipadScreenshots }) => {
      if (!isUniversal || screenshots === 0) return null;
      const partialScore = ipadScreenshots > 0 ? 5 : 0;
      return {
        score:
          ipadScreenshots >= ipadScreenshotTarget ? fullScore : partialScore,
        detail: `${ipadScreenshots} iPad screenshots`,
      };
    },
  },
  {
    id: "ratingAverage",
    factor: "ratings",
    weight: 3,
    fix: "Fix what low reviews mention, and ask for a rating right after a success moment with Apple's rating prompt.",
    measure: ({ averageRating, ratingCount }) =>
      ratingCount > 0 && averageRating > 0
        ? {
            score: averageRatingScore(averageRating),
            detail: `${averageRating.toFixed(2)} out of ${maxRating} in this country`,
          }
        : null,
  },
  {
    id: "ratingCount",
    factor: "ratings",
    weight: 2,
    fix: "Ask happy users with Apple's rating prompt.",
    measure: ({ ratingCount }) => ({
      score: ratingCountScore(ratingCount),
      detail: `${ratingCount} ratings in this country`,
    }),
  },
  {
    id: "lastUpdate",
    factor: "freshness",
    weight: 2,
    fix: "Ship an update, which also shows people that the app is maintained.",
    measure: ({ updatedAt, version }, now) => {
      if (updatedAt === null) return null;
      const days = Math.max(0, Math.floor((now - new Date(updatedAt)) / dayMs));
      return {
        score: updateBands.find(({ max }) => days <= max)?.score ?? 0,
        detail: `Days since version ${version}: ${days}`,
      };
    },
  },
  {
    id: "releaseNotes",
    factor: "freshness",
    weight: 1,
    fix: "Name what changed in What's New, the most important change first.",
    measure: ({ releaseNotes }) => {
      const notes = releaseNotes.trim();
      return {
        score: releaseNotesScore(notes),
        detail: notes
          ? `${countChars(notes)} characters of release notes`
          : "No release notes",
      };
    },
  },
  {
    id: "languages",
    factor: "freshness",
    weight: 2,
    fix: "Add languages to the app itself for the countries where it already has users. This counts the languages of the app, not translations of the listing.",
    measure: ({ languages }) =>
      languages.length > 0
        ? {
            score: bandScore(languages.length, languageBands),
            detail: `${languages.length} app languages`,
          }
        : null,
  },
];
