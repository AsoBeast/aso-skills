import { setTimeout as delay } from "node:timers/promises";
import { SkillError } from "./errors.mjs";

const requestTimeoutMs = 15_000;
const rateLimitStatuses = new Set([403, 429]);

export const unavailable = () =>
  new SkillError(
    "unavailable",
    "Apple's service did not answer. Check the connection and try again.",
  );

export const readBody = async (response) => {
  try {
    return await response.json();
  } catch {
    throw unavailable();
  }
};

export const createRequester = ({
  gapMs,
  fetch = globalThis.fetch,
  wait = delay,
  now = Date.now,
}) => {
  let nextRequestAt = 0;

  return async (url) => {
    await wait(Math.max(0, nextRequestAt - now()));
    nextRequestAt = now() + gapMs;
    const signal = AbortSignal.timeout(requestTimeoutMs);
    const response = await fetch(url, { signal }).catch(() => {
      throw unavailable();
    });
    if (rateLimitStatuses.has(response.status)) {
      throw new SkillError(
        "rate_limited",
        "Apple is limiting requests from this connection. Wait a few minutes, then try again.",
      );
    }
    return response;
  };
};
