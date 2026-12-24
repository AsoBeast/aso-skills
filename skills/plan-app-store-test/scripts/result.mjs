import { usageError } from "./lib/errors.mjs";
import {
  confidence,
  criticalValue,
  maxTreatments,
  roundTo,
  variance,
} from "./statistics.mjs";

const minOutcomes = 10;
const countsShape = /^\s*(\d+)\s*\/\s*(\d+)\s*$/;

const usage = `Usage: node read-result.mjs --original <impressions/downloads> --treatments <impressions/downloads,...>

  --original    Unique impressions and downloads of the original page, such as 10000/500
  --treatments  The same for 1 to ${maxTreatments} treatments, separated by commas

Example: node scripts/read-result.mjs --original 10000/500 --treatments 10000/600,10000/480`;

const parseCounts = (option, text) => {
  const [, impressions, downloads] = (text.match(countsShape) ?? []).map(
    Number,
  );
  if (!impressions || downloads > impressions) {
    throw usageError(
      `--${option} takes impressions/downloads such as 10000/500, without separators in the numbers.`,
    );
  }
  return { impressions, downloads, rate: downloads / impressions };
};

const hasEnough = ({ impressions, downloads }) =>
  Math.min(downloads, impressions - downloads) >= minOutcomes;

const verdictOf = (original, treatment, { low, high }) => {
  if (![original, treatment].every(hasEnough)) return "too_few";
  if (low > 0) return "better";
  return high < 0 ? "worse" : "inconclusive";
};

const toPercent = (value) => roundTo(value * 100, 2);

const compare = (original, treatment, reach) => {
  const difference = treatment.rate - original.rate;
  const margin =
    reach *
    Math.sqrt(
      variance(original.rate) / original.impressions +
        variance(treatment.rate) / treatment.impressions,
    );
  const range = { low: difference - margin, high: difference + margin };
  return {
    conversionRate: toPercent(treatment.rate),
    lift: original.rate > 0 ? toPercent(difference / original.rate) : null,
    differenceRange: {
      low: toPercent(range.low),
      high: toPercent(range.high),
    },
    verdict: verdictOf(original, treatment, range),
  };
};

export const resultCommand = {
  usage,
  options: {
    original: { type: "string" },
    treatments: { type: "string" },
  },
  run: ({ original: originalText = "", treatments: treatmentsText = "" }) => {
    const original = parseCounts("original", originalText);
    const treatments = treatmentsText
      .split(",")
      .map((text) => parseCounts("treatments", text));
    if (treatments.length > maxTreatments) {
      throw usageError(`Apple allows at most ${maxTreatments} treatments.`);
    }
    const reach = criticalValue(treatments.length);
    return {
      original: { conversionRate: toPercent(original.rate) },
      treatments: treatments.map((treatment) =>
        compare(original, treatment, reach),
      ),
      assumptions: {
        confidence: confidence * 100,
        comparisons: treatments.length,
      },
    };
  },
};
