import { setTimeout as delay } from "node:timers/promises";
import { SkillError, usageError } from "./errors.mjs";

export const searchDepth = 200;
const apiOrigin = "https://itunes.apple.com";
const appStoreHosts = new Set(["apps.apple.com", "itunes.apple.com"]);
const googlePlayHost = "play.google.com";
const appId = /^(?:id)?0*([1-9]\d*)$/i;
const appPath = /^(?:\/([a-z]{2}))?\/app\/(?:[^/]+\/)?id([1-9]\d*)\/?$/i;
const bundleId = /^[a-z\d-]+(?:\.[a-z\d-]+)+$/i;
const linkShape = /^[a-z][a-z\d+.-]*:\/\/|\//i;
const linkScheme = /^[a-z][a-z\d+.-]*:\/\//i;
const appKind = "software";
const screenshotsInSearch = 3;
const requestGapMs = 3100;
const requestTimeoutMs = 15_000;
const rateLimitStatuses = new Set([403, 429]);
const retryDelaysMs = new Map([
  ["rate_limited", 20_000],
  ["unavailable", 2_000],
]);

const expectedReference =
  "Use an App Store link such as https://apps.apple.com/us/app/name/id123456789, the numeric app ID or the bundle ID.";

const toUrl = (text) => {
  const address = linkScheme.test(text) ? text : `https://${text}`;
  return URL.canParse(address) ? new URL(address) : null;
};

const parseLink = (text) => {
  const url = toUrl(text);
  if (url?.hostname === googlePlayHost) {
    throw usageError(
      `Google Play apps are not supported. ${expectedReference}`,
    );
  }
  const match = appStoreHosts.has(url?.hostname) && url.pathname.match(appPath);
  if (!match) {
    throw usageError(`"${text}" is not an App Store app. ${expectedReference}`);
  }
  const [, country, id] = match;
  return country ? { id, country: country.toLowerCase() } : { id };
};

export const parseAppReference = (input = "") => {
  const text = input.trim();
  if (linkShape.test(text)) return parseLink(text);
  const id = text.match(appId)?.[1];
  if (id) return { id };
  if (bundleId.test(text)) return { bundleId: text };
  throw usageError(`"${text}" does not identify an app. ${expectedReference}`);
};

const toIsoDate = (value) => {
  const date = new Date(value ?? "");
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const withoutQuery = (address = "") => address.split("?", 1)[0];

const runsOnlyOnIpad = (devices) =>
  devices.length > 0 && !devices.some((device) => device.startsWith("iPhone"));

const firstScreenshots = ({ screenshotUrls = [], ipadScreenshotUrls = [] }) =>
  (screenshotUrls.length > 0 ? screenshotUrls : ipadScreenshotUrls).slice(
    0,
    screenshotsInSearch,
  );

const toApp = (record) => ({
  id: String(record.trackId),
  name: record.trackName ?? "",
  developer: record.artistName ?? "",
  url: withoutQuery(record.trackViewUrl),
  description: record.description ?? "",
  genres: record.genres ?? [],
  screenshots: record.screenshotUrls?.length ?? 0,
  ipadScreenshots: record.ipadScreenshotUrls?.length ?? 0,
  iconUrl: record.artworkUrl512 ?? "",
  firstScreenshotUrls: firstScreenshots(record),
  isUniversal: record.features?.includes("iosUniversal") ?? false,
  isIpadOnly: runsOnlyOnIpad(record.supportedDevices ?? []),
  averageRating: record.averageUserRating ?? 0,
  ratingCount: record.userRatingCount ?? 0,
  version: record.version ?? "",
  releasedAt: toIsoDate(record.releaseDate),
  updatedAt: toIsoDate(record.currentVersionReleaseDate),
  releaseNotes: record.releaseNotes ?? "",
  languages: [...new Set(record.languageCodesISO2A)],
});

const isApp = (record) => record.kind === appKind;

const unavailable = () =>
  new SkillError(
    "unavailable",
    "Apple's search service did not answer. Check the connection and try again.",
  );

const readBody = async (response) => {
  try {
    return await response.json();
  } catch {
    throw unavailable();
  }
};

const rejection = async (response, country) => {
  const { errorMessage = "" } = (await readBody(response)) ?? {};
  return errorMessage.includes("[country]")
    ? new SkillError(
        "invalid_country",
        `Apple has no App Store storefront "${country}". Use a two letter code such as us, gb or de.`,
      )
    : new SkillError(
        "invalid_request",
        `Apple rejected the request: ${errorMessage}`,
      );
};

export const createAppleClient = ({
  fetch = globalThis.fetch,
  wait = delay,
  now = Date.now,
} = {}) => {
  let nextRequestAt = 0;

  const send = async (path, params) => {
    await wait(Math.max(0, nextRequestAt - now()));
    nextRequestAt = now() + requestGapMs;
    const url = new URL(path, apiOrigin);
    url.search = new URLSearchParams(params);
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
    if (response.status === 400)
      throw await rejection(response, params.country);
    if (!response.ok) throw unavailable();
    const body = await readBody(response);
    if (!Array.isArray(body?.results)) throw unavailable();
    return body.results;
  };

  const sendWithRetry = async (path, params) => {
    try {
      return await send(path, params);
    } catch (error) {
      if (!retryDelaysMs.has(error.code)) throw error;
      await wait(retryDelaysMs.get(error.code));
      return send(path, params);
    }
  };

  const request = async (path, params) => {
    const results = await sendWithRetry(path, params);
    if (results.length > 0) return results;
    return sendWithRetry(path, { ...params, nonce: now() });
  };

  return {
    lookup: async ({ id, bundleId }, country) => {
      const reference = id ? { id } : { bundleId };
      const results = await request("/lookup", { ...reference, country });
      const record = results.find(isApp);
      if (record) return toApp(record);
      if (results.length > 0) {
        throw new SkillError(
          "unsupported_app",
          `${id ?? bundleId} is not an iPhone or iPad app. Mac apps, podcasts and developer accounts are not supported.`,
        );
      }
      throw new SkillError(
        "app_not_found",
        `The ${country} App Store has no app ${id ?? bundleId}. Check the ID, or pick a country where the app is sold.`,
      );
    },
    search: async (term, country, { isIpadOnly = false } = {}) => {
      const results = await request("/search", {
        term,
        country,
        media: "software",
        entity: isIpadOnly ? "iPadSoftware" : "software",
        limit: searchDepth,
      });
      return results.filter(isApp).map(toApp);
    },
  };
};
