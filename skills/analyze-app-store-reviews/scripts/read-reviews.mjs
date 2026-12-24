import { createAppleClient } from "./lib/apple.mjs";
import { runCommand } from "./lib/cli.mjs";
import { createReviewFeed } from "./review-feed.mjs";
import { reviewsCommand } from "./reviews.mjs";

await runCommand(reviewsCommand, {
  client: createAppleClient(),
  feed: createReviewFeed(),
});
