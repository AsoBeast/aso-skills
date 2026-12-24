import { usageError } from "./lib/errors.mjs";
import {
  confidence,
  criticalValue,
  findThreshold,
  maxTreatments,
  normalQuantile,
  roundTo,
  variance,
} from "./statistics.mjs";

const maxDays = 90;
const power = 0.8;
const wholeNumber = /^(\d{1,12})$/;
const percent = /^(\d+(?:\.\d+)?)\s*%?$/;

const usage = `Usage: node estimate-duration.mjs --daily-impressions <number> --conversion-rate <percent> --lift <percent> [--treatments <number>] [--treatment-share <percent>]

  --daily-impressions  Unique impressions of the product page per day, from App Analytics
  --conversion-rate    Current conversion rate in percent, from App Analytics
  --lift               Relative improvement to detect in percent, so 10 means 5% becomes 5.5%
  --treatments         Alternative pages in the test, 1 by default and at most ${maxTreatments}
  --treatment-share    Percent of traffic all treatments get together, an even split by default

Example: node scripts/estimate-duration.mjs --daily-impressions 2000 --conversion-rate 5 --lift 20`;

const parsePositive = (option, text = "", shape, expected) => {
  const value = Number(text.trim().match(shape)?.[1]);
  if (!(value > 0)) throw usageError(`--${option} takes ${expected}.`);
  return value;
};

const parseImpressions = (text) =>
  parsePositive(
    "daily-impressions",
    text,
    wholeNumber,
    "a whole number without separators, such as 2000",
  );

const parsePercent = (option, text) =>
  parsePositive(option, text, percent, "a percentage such as 5 or 3.5") / 100;

const parseShare = (option, text) => {
  const share = parsePercent(option, text);
  if (share >= 1) throw usageError(`--${option} must stay under 100%.`);
  return share;
};

const parseTreatments = (text = "1") => {
  const treatments = Number(text);
  if (
    !Number.isInteger(treatments) ||
    treatments < 1 ||
    treatments > maxTreatments
  ) {
    throw usageError(`Apple allows 1 to ${maxTreatments} treatments.`);
  }
  return treatments;
};

const createSizing = ({ rate, treatments, traffic }) => {
  const reach = criticalValue(treatments) + normalQuantile(power);
  const trafficRatio = traffic.original / traffic.eachTreatment;
  return (lift) => {
    const improvedRate = rate * (1 + lift);
    const spread = variance(rate) / trafficRatio + variance(improvedRate);
    return (reach ** 2 * spread) / (improvedRate - rate) ** 2;
  };
};

const findSmallestLift = (sizeFor, { rate, traffic }) => {
  const largestLift = 1 / rate - 1;
  const available = traffic.eachTreatment * maxDays;
  const isEnough = (lift) => sizeFor(lift) <= available;
  if (!isEnough(largestLift)) return null;
  return Math.ceil(findThreshold(0, largestLift, isEnough) * 1000) / 10;
};

export const durationCommand = {
  usage,
  options: {
    "daily-impressions": { type: "string" },
    "conversion-rate": { type: "string" },
    lift: { type: "string" },
    treatments: { type: "string" },
    "treatment-share": { type: "string" },
  },
  run: (values) => {
    const impressions = parseImpressions(values["daily-impressions"]);
    const rate = parseShare("conversion-rate", values["conversion-rate"]);
    const lift = parsePercent("lift", values.lift);
    const treatments = parseTreatments(values.treatments);
    const evenShare = treatments / (treatments + 1);
    const share =
      values["treatment-share"] === undefined
        ? evenShare
        : parseShare("treatment-share", values["treatment-share"]);
    if (rate * (1 + lift) >= 1) {
      throw usageError("This lift would raise the conversion rate over 100%.");
    }
    const traffic = {
      original: impressions * (1 - share),
      eachTreatment: (impressions * share) / treatments,
    };
    const sizeFor = createSizing({ rate, treatments, traffic });
    const days = sizeFor(lift) / traffic.eachTreatment;
    return {
      impressionsPerDay: {
        original: Math.round(traffic.original),
        eachTreatment: Math.round(traffic.eachTreatment),
      },
      impressionsNeeded: {
        original: Math.ceil(days * traffic.original),
        eachTreatment: Math.ceil(days * traffic.eachTreatment),
      },
      daysNeeded: Math.ceil(days),
      fitsIn90Days: Math.ceil(days) <= maxDays,
      smallestLiftIn90Days: findSmallestLift(sizeFor, { rate, traffic }),
      assumptions: {
        conversionRate: roundTo(rate * 100, 4),
        targetRate: roundTo(rate * (1 + lift) * 100, 4),
        confidence: confidence * 100,
        power: power * 100,
        comparisons: treatments,
      },
    };
  },
};
