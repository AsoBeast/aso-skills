import assert from "node:assert/strict";
import { test } from "node:test";
import { durationCommand } from "../skills/plan-app-store-test/scripts/duration.mjs";
import { resultCommand } from "../skills/plan-app-store-test/scripts/result.mjs";
import { normalQuantile } from "../skills/plan-app-store-test/scripts/statistics.mjs";

const plan = (values) =>
  durationCommand.run({
    "daily-impressions": "2000",
    "conversion-rate": "5",
    lift: "20",
    ...values,
  });

const hasCode = (code) => (error) => error.code === code;

test("matches the published normal quantiles", () => {
  for (const [probability, expected] of [
    [0.8, 0.8416],
    [0.95, 1.6449],
    [0.975, 1.96],
    [0.5, 0],
  ]) {
    assert.ok(Math.abs(normalQuantile(probability) - expected) < 0.0005);
  }
});

test("sizes an even test like the textbook formula", () => {
  const result = plan({});
  assert.deepEqual(result.impressionsPerDay, {
    original: 1000,
    eachTreatment: 1000,
  });
  const variance = 0.05 * 0.95 + 0.06 * 0.94;
  const expected = ((1.6449 + 0.8416) ** 2 * variance) / 0.01 ** 2;
  assert.ok(Math.abs(result.impressionsNeeded.eachTreatment - expected) < 10);
  assert.equal(result.daysNeeded, Math.ceil(expected / 1000));
  assert.equal(result.fitsIn90Days, true);
});

test("counts the larger original page when the split is uneven", () => {
  const result = plan({ "treatment-share": "20" });
  const variance = (0.05 * 0.95) / 4 + 0.06 * 0.94;
  const expected = ((1.6449 + 0.8416) ** 2 * variance) / 0.01 ** 2;
  assert.ok(Math.abs(result.impressionsNeeded.eachTreatment - expected) < 10);
});

test("says when a test cannot finish within Apple's 90 days", () => {
  const result = plan({ "daily-impressions": "50", lift: "5" });
  assert.equal(result.fitsIn90Days, false);
  assert.ok(result.daysNeeded > 90);
  assert.ok(result.smallestLiftIn90Days > 5);
});

test("finds the smallest lift that just fits", () => {
  const { smallestLiftIn90Days } = plan({ "daily-impressions": "300" });
  const daysFor = (lift) =>
    plan({ "daily-impressions": "300", lift: String(lift) }).daysNeeded;
  assert.ok(daysFor(smallestLiftIn90Days) <= 90);
  assert.ok(daysFor(smallestLiftIn90Days - 0.2) > 90);
});

test("has no lift to offer when almost nobody sees the page", () => {
  const tiny = plan({
    "daily-impressions": "1",
    "conversion-rate": "95",
    lift: "5",
    treatments: "3",
  });
  assert.equal(tiny.smallestLiftIn90Days, null);
});

test("needs longer for more treatments and for a smaller share", () => {
  const { daysNeeded } = plan({});
  const three = plan({ treatments: "3" });
  assert.ok(three.daysNeeded > daysNeeded);
  assert.ok(plan({ "treatment-share": "10" }).daysNeeded > daysNeeded);
  assert.equal(three.assumptions.comparisons, 3);
});

test("splits traffic the way Apple describes", () => {
  const result = plan({
    "daily-impressions": "1000",
    treatments: "2",
    "treatment-share": "40",
  });
  assert.deepEqual(result.impressionsPerDay, {
    original: 600,
    eachTreatment: 200,
  });
});

test("rejects plans that make no sense", () => {
  for (const values of [
    { "daily-impressions": undefined },
    { "daily-impressions": "0" },
    { "daily-impressions": "2.000" },
    { "daily-impressions": "2,000" },
    { "daily-impressions": "0x10" },
    { "daily-impressions": "9".repeat(320) },
    { "conversion-rate": "1e-320" },
    { "conversion-rate": "3,5" },
    { "treatment-share": "" },
    { "conversion-rate": "0" },
    { "conversion-rate": "100" },
    { "conversion-rate": "five" },
    { lift: "-5" },
    { "conversion-rate": "60", lift: "80" },
    { treatments: "4" },
    { treatments: "1.5" },
    { "treatment-share": "100" },
  ]) {
    assert.throws(() => plan(values), hasCode("usage"), JSON.stringify(values));
  }
});

test("reads percent signs in the input", () => {
  assert.equal(
    plan({ "conversion-rate": "5%", lift: "20 %" }).daysNeeded,
    plan({}).daysNeeded,
  );
});

const judge = (original, treatments) =>
  resultCommand.run({ original, treatments });

test("calls a clear winner and a clear loser", () => {
  const result = judge("10000/500", "10000/600,10000/400");
  assert.deepEqual(
    result.treatments.map(({ verdict }) => verdict),
    ["better", "worse"],
  );
  assert.equal(result.original.conversionRate, 5);
  assert.equal(result.treatments[0].conversionRate, 6);
  assert.equal(result.treatments[0].lift, 20);
});

test("calls a small difference inconclusive and shows the range", () => {
  const [treatment] = judge("5200/312", "5100/330").treatments;
  assert.equal(treatment.verdict, "inconclusive");
  assert.ok(treatment.differenceRange.low < 0);
  assert.ok(treatment.differenceRange.high > 0);
});

test("asks more of a result when several treatments ran", () => {
  const alone = judge("10000/500", "10000/555").treatments[0];
  const together = judge("10000/500", "10000/555,10000/500,10000/500");
  assert.equal(alone.verdict, "better");
  assert.equal(together.treatments[0].verdict, "inconclusive");
});

test("gives no verdict on a handful of downloads", () => {
  for (const [original, treatment] of [
    ["100/9", "100/30"],
    ["100/30", "100/0"],
    ["100/30", "100/95"],
  ]) {
    const [{ verdict }] = judge(original, treatment).treatments;
    assert.equal(verdict, "too_few", `${original} ${treatment}`);
  }
});

test("shows no lift when the original has no downloads", () => {
  const [treatment] = judge("100/0", "100/20").treatments;
  assert.equal(treatment.lift, null);
});

test("names the option that is missing", () => {
  assert.throws(() => judge(undefined, "10/1"), /--original/);
  assert.throws(() => judge("10/1", undefined), /--treatments/);
});

test("rejects counts it cannot read", () => {
  for (const [original, treatments] of [
    [undefined, "10/1"],
    ["100/10", undefined],
    ["100", "100/10"],
    ["100/110", "100/10"],
    ["0/0", "100/10"],
    ["100/10", "100/10,100/10,100/10,100/10"],
  ]) {
    assert.throws(() => judge(original, treatments), hasCode("usage"));
  }
});
