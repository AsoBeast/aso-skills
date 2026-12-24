const stopWords = new Set(
  `
  a about above after again against all am an and any are as at be
  because been before being below between both but by can cannot could
  did do does doing down during each few for from further had has have
  having he her here hers herself him himself his how i if in into is it
  its itself me more most my myself no nor not of off on once only or
  other our ours ourselves out over own same she should so some such than
  that the their theirs them themselves then there these they this those
  through to too under until up very was we were what when where which
  while who whom why will with would you your yours yourself yourselves
  app apps free best new official get download
  `
    .trim()
    .split(/\s+/),
);
const segmenter = new Intl.Segmenter("en", { granularity: "word" });
const nonWordCharacters = /[^\p{L}\p{M}\p{N}]/gu;
const dottedSmallI = "i\u0307";
export const termSeparators = /[\n,，、;；]+/;
const whitespace = /\s+/g;
const shownOpeningChars = 100;
const minPluralLength = 4;
const minPhraseWordLength = 2;
const englishShare = 0.03;
const englishMarkers = new Set([
  "the",
  "and",
  "with",
  "your",
  "you",
  "this",
  "that",
  "are",
  "from",
]);
const accents = /[\u0300-\u036f]/g;
const alphabetic = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/u;
const pluralEndings = [
  { suffix: "ies", singular: "y" },
  { suffix: "es", singular: "" },
  { suffix: "s", singular: "" },
];

export const parseTerms = (text = "") => {
  const terms = new Map();
  for (const part of text.split(termSeparators)) {
    const term = part.trim().replace(whitespace, " ");
    const key = term.toLowerCase();
    if (term && !terms.has(key)) terms.set(key, term);
  }
  return [...terms.values()];
};

export const countChars = (text) => [...text.normalize("NFC")].length;

export const shorten = (text, maxCharacters) => {
  const characters = [...text];
  return characters.length > maxCharacters
    ? `${characters.slice(0, maxCharacters).join("").trimEnd()}…`
    : text;
};

export const openingOf = (text) =>
  shorten(text.trim().split("\n", 1)[0].trim(), shownOpeningChars);

export const countBytes = (text) =>
  new TextEncoder().encode(text.normalize("NFC")).length;

export const foldAccents = (text) =>
  text.normalize("NFD").replace(accents, "").normalize("NFC");

export const isAlphabetic = (text) => alphabetic.test(text);

export const wordKey = (word) =>
  word
    .normalize("NFC")
    .toLowerCase()
    .replaceAll(dottedSmallI, "i")
    .replace(nonWordCharacters, "");

export const wordsOf = (text) =>
  [...segmenter.segment(text)]
    .filter(({ isWordLike }) => isWordLike)
    .map(({ segment }) => wordKey(segment))
    .filter(Boolean);

export const isFiller = (key) => stopWords.has(key);

export const contentWords = (text) =>
  wordsOf(text).filter((word) => !isFiller(word));

const isPhraseWord = (word) =>
  word.length >= minPhraseWordLength && !isFiller(word);

export const phrasesOf = (text) => {
  const words = wordsOf(text);
  const pairs = words
    .slice(1)
    .map((word, index) => [words[index], word])
    .filter((pair) => pair.every(isPhraseWord));
  const singles = words.filter(isPhraseWord).map((word) => [word]);
  return [...singles, ...pairs];
};

export const singularForms = (key) => {
  if (key.length < minPluralLength || key.endsWith("ss")) return [];
  return pluralEndings
    .filter(({ suffix }) => key.endsWith(suffix))
    .map(({ suffix, singular }) => key.slice(0, -suffix.length) + singular);
};

export const isEnglish = (text) => {
  const words = wordsOf(text);
  const markers = words.filter((word) => englishMarkers.has(word));
  return words.length > 0 && markers.length / words.length >= englishShare;
};
