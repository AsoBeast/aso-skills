export const appRecord = (overrides = {}) => ({
  wrapperType: "software",
  kind: "software",
  trackId: 1,
  trackName: "Habit Garden: Daily Tracker",
  artistName: "Garden Labs",
  trackViewUrl: "https://apps.apple.com/us/app/habit-garden/id1?uo=4",
  description: "Build a habit that lasts and see your streak grow every day.",
  genres: ["Productivity"],
  features: ["iosUniversal"],
  supportedDevices: ["iPhone15-iPhone15", "iPadAir-iPadAir"],
  screenshotUrls: ["a", "b", "c"],
  ipadScreenshotUrls: ["a"],
  averageUserRating: 4.6,
  userRatingCount: 250,
  version: "2.1",
  releaseDate: "2025-01-10T08:00:00Z",
  currentVersionReleaseDate: "2026-12-01T08:00:00Z",
  releaseNotes: "Streaks can now be paused while you are on holiday.",
  languageCodesISO2A: ["EN", "DE"],
  ...overrides,
});

export const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status });

export const appleResults = (records) =>
  jsonResponse({ resultCount: records.length, results: records });

export const fakeFetch = (...replies) => {
  const urls = [];
  const fetch = async (url) => {
    urls.push(new URL(url));
    const reply = replies.length > 1 ? replies.shift() : replies[0];
    return reply(new URL(url));
  };
  return { fetch, urls };
};

export const fakeClock = () => {
  const waits = [];
  let time = 0;
  return {
    waits,
    now: () => time,
    wait: async (milliseconds) => {
      waits.push(milliseconds);
      time += milliseconds;
    },
  };
};

export const collect = () => {
  const chunks = [];
  return {
    write: (chunk) => chunks.push(chunk),
    text: () => chunks.join(""),
  };
};
