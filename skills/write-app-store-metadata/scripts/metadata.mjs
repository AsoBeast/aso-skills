import { usageError } from "./lib/errors.mjs";
import {
  countBytes,
  countChars,
  isAlphabetic,
  isFiller,
  parseTerms,
  singularForms,
  termSeparators,
  wordKey,
  wordsOf,
} from "./lib/words.mjs";

const limits = { name: 30, subtitle: 30, keywords: 100 };
const genericWords = new Set(["game", "games"]);
const genericEverywhere = new Set(["app", "apps"]);
const minKeywordChars = 3;
const separator = ",";
const everySeparator = new RegExp(termSeparators, "g");
const wastedSpace = /\s,|,\s|^\s|\s$|\s{2}/;
const wordBreak = /\s+/;
const specialCharacter = /[^\p{L}\p{M}\p{N}]/u;
const closingSymbols = /[+#]+(?=[^\p{L}\p{N}]*$)/u;
const otherSeparator = /[\n，、;；]/;
const languageCode = /^[a-z]{2,3}$/;

const messages = {
  overLimit: "Longer than Apple allows for this field.",
  overBytes:
    "Within 100 characters but over 100 bytes. Apple's search guide says characters and App Store Connect Help says bytes, so confirm that App Store Connect accepts it.",
  otherSeparators:
    "Apple asks for keywords separated by commas. Use , instead of a semicolon, a line break or another comma.",
  extraSpaces: "Apple asks for commas without spaces around them.",
  emptyKeywords: "Two commas in a row, or a comma at either end, add nothing.",
  tooShort:
    "Apple's help says that each keyword is longer than two characters. Keep it only if App Store Connect accepts it.",
  specialCharacters:
    "Apple advises against special characters unless they are part of the brand.",
  fillerWords: "Apple advises against filler and generic words.",
  alreadyInName: "Apple advises against repeating words from the app name.",
  alreadyInSubtitle: "Apple advises against repeating words from the subtitle.",
  alreadyInCategory: "Apple advises against repeating words from the category.",
  alreadyInDeveloper:
    "Apple already makes the app searchable by its company name.",
  duplicates: "A repeated word only uses characters.",
  plurals: "Apple treats plurals of words already included as duplicates.",
};

const usage = `Usage: node check-metadata.mjs [--name <text>] [--subtitle <text>] [--keywords <list>] [--categories <list>] [--developer <name>] [--targets <list>] [--locale <code>]

  --name        App name, ${limits.name} characters
  --subtitle    Subtitle, ${limits.subtitle} characters
  --keywords    Keyword field exactly as you would submit it, ${limits.keywords} characters
  --categories  App Store categories separated by commas
  --developer   Developer name shown on the App Store
  --targets     Phrases the listing should cover, separated by commas
  --locale      Language of the draft, en-US by default

Example: node scripts/check-metadata.mjs --name "Habit Garden" --keywords "streak,planner"`;

const createIssues = () => {
  const issues = new Map();
  return {
    add: (field, rule, word) => {
      const key = `${field} ${rule}`;
      const issue = issues.get(key) ?? {
        field,
        rule,
        message: messages[rule],
        words: [],
      };
      if (word && !issue.words.includes(word)) issue.words.push(word);
      issues.set(key, issue);
    },
    list: () => [...issues.values()],
  };
};

const createLanguageRules = (isEnglishDraft) => ({
  isFiller: (key) =>
    genericEverywhere.has(key) ||
    (isEnglishDraft && (isFiller(key) || genericWords.has(key))),
  singulars: (key) => (isEnglishDraft ? singularForms(key) : []),
});

const termKey = (word) => {
  const key = wordKey(word);
  return key && key + (word.match(closingSymbols)?.[0] ?? "");
};

const splitWords = (text) =>
  text
    .split(wordBreak)
    .map((word) => ({ word, key: termKey(word) }))
    .filter(({ key }) => key);

const termsOf = (text) =>
  splitWords(text).flatMap(({ word, key }) =>
    key === wordKey(word) ? wordsOf(word) : [key],
  );

const keysOf = (text) =>
  new Set([...splitWords(text).map(({ key }) => key), ...termsOf(text)]);

const checkLengths = (fields, issues) => {
  for (const [field, { characters, limit }] of Object.entries(fields)) {
    if (characters > limit) issues.add(field, "overLimit");
  }
  const { characters, bytes, limit } = fields.keywords;
  if (characters <= limit && bytes > limit) issues.add("keywords", "overBytes");
};

const checkVisibleText = ({ name, subtitle }, rules, issues) => {
  const nameKeys = keysOf(name);
  const visibleFields = { name, subtitle };
  for (const [field, text] of Object.entries(visibleFields)) {
    const seen = new Set();
    for (const { word, key } of splitWords(text)) {
      if (rules.isFiller(key)) continue;
      if (seen.has(key)) issues.add(field, "duplicates", word);
      else if (field === "subtitle" && nameKeys.has(key)) {
        issues.add(field, "alreadyInName", word);
      }
      seen.add(key);
    }
  }
};

const createKeywordRule = (
  { name, subtitle, keywords, categories, developer },
  rules,
) => {
  const nameKeys = keysOf(name);
  const subtitleKeys = keysOf(subtitle);
  const categoryKeys = keysOf(categories.join(" "));
  const developerKeys = keysOf(developer);
  const listingKeys = new Set([...nameKeys, ...subtitleKeys, ...categoryKeys]);
  const listingSingulars = new Set([...listingKeys].flatMap(rules.singulars));
  const fieldKeys = keysOf(keywords.replaceAll(everySeparator, " "));
  const isPlural = (key) =>
    listingSingulars.has(key) ||
    rules
      .singulars(key)
      .some((singular) => listingKeys.has(singular) || fieldKeys.has(singular));

  return (key, usedKeys) => {
    if (!key) return "specialCharacters";
    if (usedKeys.has(key)) return "duplicates";
    if (rules.isFiller(key)) return "fillerWords";
    if (nameKeys.has(key)) return "alreadyInName";
    if (subtitleKeys.has(key)) return "alreadyInSubtitle";
    if (categoryKeys.has(key)) return "alreadyInCategory";
    if (developerKeys.has(key)) return "alreadyInDeveloper";
    return isPlural(key) ? "plurals" : null;
  };
};

const isTooShort = (keyword) =>
  countChars(keyword) < minKeywordChars && isAlphabetic(keyword);

const cleanKeywords = (draft, rules, issues) => {
  const ruleFor = createKeywordRule(draft, rules);
  const usedKeys = new Set();
  const cleanEntry = (entry) => {
    const entryWords = entry.split(wordBreak).filter(Boolean);
    const isPhrase = entryWords.length > 1;
    const kept = new Map();
    for (const word of entryWords) {
      const key = termKey(word);
      const rule = ruleFor(key, new Set([...usedKeys, ...kept.keys()]));
      if (rule) issues.add("keywords", rule, word);
      if (rule && !(isPhrase && rule === "fillerWords")) continue;
      if (specialCharacter.test(word)) {
        issues.add("keywords", "specialCharacters", word);
      }
      kept.set(key, word);
    }
    const keyword = [...kept.values()].join(" ");
    if (isTooShort(keyword)) issues.add("keywords", "tooShort", keyword);
    for (const key of kept.keys()) usedKeys.add(key);
    return keyword;
  };
  return draft.keywords
    .split(termSeparators)
    .map(cleanEntry)
    .filter(Boolean)
    .join(separator);
};

const checkSeparators = (keywords, issues) => {
  if (!keywords.trim()) return;
  if (otherSeparator.test(keywords)) issues.add("keywords", "otherSeparators");
  if (wastedSpace.test(keywords)) issues.add("keywords", "extraSpaces");
  if (keywords.split(separator).some((entry) => !entry.trim())) {
    issues.add("keywords", "emptyKeywords");
  }
};

const createCoverage = (draft, rules) => {
  const { name, subtitle, keywords, categories, developer } = draft;
  const keywordText = keywords.replaceAll(everySeparator, " ");
  const words = [
    ...keysOf(
      [name, subtitle, keywordText, developer, ...categories].join(" "),
    ),
  ];
  const covered = new Set([...words, ...words.flatMap(rules.singulars)]);
  const isCovered = (word) =>
    covered.has(word) ||
    rules.singulars(word).some((singular) => covered.has(singular));

  return (phrase) => {
    const phraseWords = termsOf(phrase);
    const distinctive = phraseWords.filter((word) => !rules.isFiller(word));
    const needed = distinctive.length > 0 ? distinctive : phraseWords;
    const missingWords = needed.filter((word) => !isCovered(word));
    const ignoredWords = phraseWords.filter(
      (word) => !needed.includes(word) && !isCovered(word),
    );
    return {
      phrase,
      isCovered: needed.length > 0 && missingWords.length === 0,
      missingWords,
      ignoredWords,
    };
  };
};

const measure = (text, limit) => ({
  characters: countChars(text),
  bytes: countBytes(text),
  limit,
});

export const checkMetadata = ({
  name,
  subtitle,
  keywords,
  categories = [],
  developer = "",
  targets = [],
  locale = "en-US",
}) => {
  const isEnglishDraft = new Intl.Locale(locale).language === "en";
  const rules = createLanguageRules(isEnglishDraft);
  const draft = { name, subtitle, keywords, categories, developer };
  const fields = {
    name: measure(name, limits.name),
    subtitle: measure(subtitle, limits.subtitle),
    keywords: measure(keywords, limits.keywords),
  };
  const issues = createIssues();
  checkLengths(fields, issues);
  checkVisibleText(draft, rules, issues);
  checkSeparators(keywords, issues);
  const cleanedKeywords = cleanKeywords(draft, rules, issues);
  return {
    fields,
    issues: issues.list(),
    cleanedKeywords,
    cleanedCharacters: countChars(cleanedKeywords),
    languageRules: isEnglishDraft ? "english" : "skipped",
    targets: targets.map(createCoverage(draft, rules)),
  };
};

const parseLocale = (text = "en-US") => {
  try {
    const locale = new Intl.Locale(text);
    if (languageCode.test(locale.language)) return locale.toString();
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
  throw usageError(
    `"${text}" is not a language code such as en-US, de-DE or ja.`,
  );
};

export const metadataCommand = {
  usage,
  options: {
    name: { type: "string", default: "" },
    subtitle: { type: "string", default: "" },
    keywords: { type: "string", default: "" },
    categories: { type: "string" },
    developer: { type: "string" },
    targets: { type: "string" },
    locale: { type: "string" },
  },
  run: ({ name = "", subtitle = "", keywords = "", ...values }) => {
    if (![name, subtitle, keywords].some((text) => text.trim())) {
      throw usageError("Pass --name, --subtitle or --keywords.");
    }
    return checkMetadata({
      name: name.trim(),
      subtitle: subtitle.trim(),
      keywords,
      categories: parseTerms(values.categories),
      developer: values.developer,
      targets: parseTerms(values.targets),
      locale: parseLocale(values.locale),
    });
  },
};
