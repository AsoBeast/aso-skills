---
name: plan-app-store-test
description: Use when someone wants to A/B test App Store screenshots, an icon or a preview video with product page optimization, asks how long such a test must run or whether they have enough traffic, or whether a finished test really won. Not for Google Play experiments or paywall tests.
license: MIT
compatibility: Needs Node.js 22 or newer.
---

# Plan an App Store product page test

Apple's product page optimization compares the original page with up to 3 treatments for at most 90 days, one test at a time. Only the icon, screenshots and app previews can be tested, not the name, subtitle or description. An icon treatment must already be in the app binary, new assets go through App Review, a running test cannot be changed, and applying a treatment ends it. The scripts calculate whether a test can finish in that time and whether a result is more than chance. They run offline and need Node.js 22 or newer.

## Before the test

1. Ask for Impressions (Unique Devices) per day and the Conversion Rate, both from App Analytics in App Store Connect, not Product Page Views. Never guess them, because the whole answer depends on them. When the person says "views" or "visits", ask whether the number is unique impressions, and call the answer provisional until they confirm.
2. Ask what the treatment changes and why it should help. One change per treatment shows what caused a result.
3. From this skill's folder, run:

```bash
node scripts/estimate-duration.mjs --daily-impressions 2000 --conversion-rate 5 --lift 20 --treatments 1
```

`--lift` is relative, so 20 turns 5% into 6%. Compare `assumptions.conversionRate` with what the person said, because 0.05 is read as 0.05%. When the person has no target, run it with 20 and lead with `smallestLiftIn90Days`, because that number does not depend on a guess.

| Field                  | Meaning                                                                       |
| ---------------------- | ----------------------------------------------------------------------------- |
| `daysNeeded`           | Days until a real lift of this size shows up in 8 of 10 tests                 |
| `fitsIn90Days`         | Whether that is within Apple's limit                                          |
| `smallestLiftIn90Days` | The smallest lift in percent this traffic can prove, or `null` when none fits |

When the test does not fit, run it again with fewer treatments or an even split, and suggest a bolder change. When only a very large lift fits, say plainly that this app has too little traffic for a test. Improving the page with the `audit-app-store-listing` skill is a better use of the time.

Run every test for at least 14 days, even when `daysNeeded` is smaller, because people behave differently on weekdays and weekends.

Answer with the days needed, the smallest provable lift, the setup you recommend and the date to look at the result. Agree on that date before the start, because a test that stops at the first good day often picks a false winner.

## After the test

```bash
node scripts/read-result.mjs --original 10000/500 --treatments 10000/600,10000/480
```

Each pair is unique impressions and downloads of one page, without thousands separators.

| `verdict`      | Say                                                                              |
| -------------- | -------------------------------------------------------------------------------- |
| `better`       | The treatment converts better. Give `differenceRange`, not only `lift`           |
| `worse`        | The original converts better. Keep it                                            |
| `inconclusive` | The data fits both a gain and a loss. This is not proof that the pages are equal |
| `too_few`      | A page has fewer than 10 downloads or 10 people who left. Let the test run on    |

`differenceRange` is in percentage points and `lift` in percent of the original rate.

App Store Connect shows its own confidence for a test, from its own method. When the two disagree, say so and follow App Store Connect.

These numbers hold only for pages shown at random in the same period. Two months before and after a change are not a test, because season, ads and rankings changed too. Say that when the person brings such numbers.

## Errors

The scripts print `{"error": {"code": "usage", "message"}}` and exit with 2 when a number is missing or wrong. Pass the message on.
