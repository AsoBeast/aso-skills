import { randomUUID } from "node:crypto";
import { createRequester, readBody, unavailable } from "./lib/requests.mjs";

const feedOrigin = "https://itunes.apple.com";
const reviewsPerPage = 50;
const requestGapMs = 1000;
const maxAttempts = 30;
const maxFailures = 3;

const emptyPage = { reviews: [], isFull: false };

const toReview = (entry) => ({
  id: entry.id?.label,
  stars: Number(entry["im:rating"].label),
  version: entry["im:version"]?.label ?? "",
  date: entry.updated?.label.slice(0, 10) ?? "",
  title: entry.title?.label.trim() ?? "",
  text: entry.content?.label.trim() ?? "",
});

const toPage = (body) => {
  const entries = [body?.feed?.entry ?? []].flat();
  return {
    reviews: entries.filter((entry) => entry["im:rating"]).map(toReview),
    isFull: entries.length >= reviewsPerPage,
  };
};

export const createReviewFeed = (services = {}) => {
  const request = createRequester({ ...services, gapMs: requestGapMs });

  const requestPage = async ({ id, country, page }) => {
    const path = `/${country}/rss/customerreviews/page=${page}/id=${id}/sortby=mostrecent/json`;
    const url = new URL(path, feedOrigin);
    url.searchParams.set("nonce", randomUUID());
    const response = await request(url);
    if (!response.ok) throw unavailable();
    return toPage(await readBody(response));
  };

  return {
    readPage: async (address) => {
      let failures = 0;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const page = await requestPage(address);
          if (page.reviews.length > 0) return page;
        } catch (error) {
          failures += 1;
          if (error.code !== "unavailable" || failures === maxFailures) {
            throw error;
          }
        }
      }
      return emptyPage;
    },
  };
};
