export const confidence = 0.9;
export const maxTreatments = 3;

const searchSteps = 60;
const normalLimit = 10;

export const findThreshold = (low, high, isReached) => {
  let [below, above] = [low, high];
  for (let step = 0; step < searchSteps; step += 1) {
    const middle = (below + above) / 2;
    if (isReached(middle)) above = middle;
    else below = middle;
  }
  return above;
};

const normalCumulative = (value) => {
  if (value < 0) return 1 - normalCumulative(-value);
  const scale = 1 / (1 + 0.2316419 * value);
  const density = Math.exp(-(value ** 2) / 2) / Math.sqrt(2 * Math.PI);
  const series = [
    0.31938153, -0.356563782, 1.781477937, -1.821255978, 1.330274429,
  ].reduceRight((sum, coefficient) => (sum + coefficient) * scale, 0);
  return 1 - density * series;
};

export const normalQuantile = (probability) =>
  findThreshold(
    -normalLimit,
    normalLimit,
    (value) => normalCumulative(value) >= probability,
  );

export const criticalValue = (comparisons) =>
  normalQuantile(1 - (1 - confidence) / (2 * comparisons));

export const variance = (rate) => rate * (1 - rate);

export const roundTo = (value, digits) => Number(value.toFixed(digits));
