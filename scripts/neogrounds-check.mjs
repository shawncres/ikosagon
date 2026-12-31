// Deterministic checks for Neogrounds catalog parsing, rating validation, and aggregate maths.
// Optional render pass: NEOGROUNDS_BASE_URL=http://127.0.0.1:3000 npm run check:neogrounds
// Run: npx tsx --tsconfig tsconfig.json scripts/neogrounds-check.mjs
import { ASPECT_IDS } from "../lib/neogrounds/aspects.ts";
import { getAllGames, getLiveGames, getTodayLiveGames, parseGameList, validateCatalog } from "../lib/neogrounds/games.ts";
import {
  applyVote,
  averageOf,
  emptyAggregate,
  formatAverage,
  formatOverall,
  isAverageVisible,
  overallScore,
  rankGamesForAspect,
  rankGamesOverall,
  validateRatingInput,
} from "../lib/neogrounds/ratings.ts";
import { ratingsConfigured } from "../lib/neogrounds/redis.ts";
import { hashId, readAnonId } from "../lib/neogrounds/store.ts";

let pass = 0;
const fails = [];
function ok(cond, name, detail = "") {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? ` -> ${detail}` : ""}`);
}
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);

const live = getLiveGames();
const liveSlugs = new Set(live.map((game) => game.slug));

const SEEDS = ["infinite-end", "bezel-boy"];
ok(SEEDS.every((slug) => liveSlugs.has(slug)), "owned seed titles stay live");
ok(
  live.every((game) => game.status === "live"),
  "live filter only returns live entries",
);
const seedLive = live.filter((game) => SEEDS.includes(game.slug));

const allGames = getAllGames();
const pendingSlugs = allGames.filter((game) => game.status === "pending").map((game) => game.slug);
ok(
  allGames.every((game) => game.status === "live" || game.status === "pending"),
  "every catalog row is live or pending",
);
ok(new Set(allGames.map((game) => game.slug)).size === allGames.length, "catalog slugs are unique");
eq(validateCatalog(allGames), [], "catalog slugs, https urls, and scores validate");
ok(
  getTodayLiveGames().every((game) => game.status === "live"),
  "Today strip only shows live games",
);
ok(
  allGames.find((game) => game.slug === "null-divinity-extended")?.screenshot === undefined,
  "null-divinity screenshot stays blank because the scout still was a video",
);
ok(
  allGames.find((game) => game.slug === "nebula-x")?.description ===
    "3D top-down arcade shooter in an asteroid field with splitting rocks, drone packs, mechanical worms and a recurring Leviathan boss.",
  "nebula-x uses the cleaned description",
);

const pendingHidden = parseGameList([
  { ...live[0], slug: "pending-demo", status: "pending" },
  live[1],
]).filter((game) => game.status === "live");
eq(
  pendingHidden.map((game) => game.slug),
  ["bezel-boy"],
  "pending entries stay out of a live filter",
);

eq(validateRatingInput(null, liveSlugs), { ok: false, error: "JSON body required." }, "rejects non-object body");
eq(
  validateRatingInput({ slug: "nope", aspect: "visuals", score: 5 }, liveSlugs).ok,
  false,
  "rejects unknown slug",
);
eq(
  validateRatingInput({ slug: "infinite-end", aspect: "graphics", score: 5 }, liveSlugs).ok,
  false,
  "rejects unknown aspect",
);
eq(
  validateRatingInput({ slug: "infinite-end", aspect: "visuals", score: 0 }, liveSlugs).ok,
  false,
  "rejects score 0",
);
eq(
  validateRatingInput({ slug: "infinite-end", aspect: "visuals", score: 6 }, liveSlugs).ok,
  false,
  "rejects score 6",
);
eq(
  validateRatingInput({ slug: "infinite-end", aspect: "visuals", score: 3.5 }, liveSlugs).ok,
  false,
  "rejects non-integer score",
);
eq(
  validateRatingInput({ slug: "infinite-end", aspect: "visuals", score: "4" }, liveSlugs).ok,
  false,
  "rejects numeric strings",
);
eq(
  validateRatingInput({ slug: "infinite-end", aspect: "visuals", score: 4 }, liveSlugs),
  { ok: true, value: { slug: "infinite-end", aspect: "visuals", score: 4 } },
  "accepts a valid rating",
);

let agg = emptyAggregate();
agg = applyVote(agg, 5, null);
agg = applyVote(agg, 3, null);
eq(agg, { sum: 8, count: 2 }, "first votes add to sum and count");
ok(averageOf(agg) === 4, "average is sum/count");
ok(!isAverageVisible(agg), "averages hide below 3 votes");
eq(formatAverage(agg), "needs votes", "display says needs votes under the floor");
agg = applyVote(agg, 4, null);
ok(isAverageVisible(agg), "averages show at 3 votes");
eq(formatAverage(agg), "4.00", "visible average is two decimals");
agg = applyVote(agg, 1, 5);
eq(agg, { sum: 8, count: 3 }, "re-rate replaces the old score and keeps count");
eq(formatAverage(agg), "2.67", "re-rate updates the average");

const overallHidden = overallScore([
  { sum: 8, count: 2 },
  { sum: 0, count: 0 },
]);
ok(!overallHidden.visible, "overall hides when no aspect meets the floor");
eq(formatOverall(overallHidden), "needs votes", "overall display needs votes");

const overallShown = overallScore([
  { sum: 12, count: 3 },
  { sum: 9, count: 3 },
  { sum: 4, count: 1 },
]);
ok(overallShown.visible, "overall shows when at least one aspect meets the floor");
ok(Math.abs((overallShown.average ?? 0) - 3.5) < 1e-9, "overall is the mean of visible aspect averages");
eq(formatOverall(overallShown), "3.50", "overall display uses two decimals");

const editorial = rankGamesForAspect(
  seedLive,
  { "infinite-end": { sum: 3, count: 1 }, "bezel-boy": { sum: 15, count: 3 } },
  false,
);
eq(
  editorial.map((row) => row.game.slug),
  ["infinite-end", "bezel-boy"],
  "leaderboards use editorial order when ratings are off",
);

const rated = rankGamesForAspect(
  seedLive,
  { "infinite-end": { sum: 6, count: 3 }, "bezel-boy": { sum: 15, count: 3 } },
  true,
);
eq(
  rated.map((row) => row.game.slug),
  ["bezel-boy", "infinite-end"],
  "aspect boards rank by visible average",
);

const overallRank = rankGamesOverall(
  seedLive,
  {
    "infinite-end": Object.fromEntries(ASPECT_IDS.map((id) => [id, { sum: 12, count: 3 }])),
    "bezel-boy": Object.fromEntries(ASPECT_IDS.map((id) => [id, { sum: 6, count: 3 }])),
  },
  ASPECT_IDS,
  true,
);
eq(
  overallRank.map((row) => row.game.slug),
  ["infinite-end", "bezel-boy"],
  "overall board ranks by mean aspect average",
);

ok(readAnonId("abc") === null, "short cookie ids are rejected");
ok(typeof hashId("visitor") === "string" && hashId("visitor").length === 64, "ids hash to sha256 hex");
ok(hashId("visitor") !== "visitor", "stored ids are hashed");

const kvUrl = process.env.KV_REST_API_URL;
const kvToken = process.env.KV_REST_API_TOKEN;
const upUrl = process.env.UPSTASH_REDIS_REST_URL;
const upToken = process.env.UPSTASH_REDIS_REST_TOKEN;
ok(
  ratingsConfigured() === Boolean((kvUrl && kvToken) || (upUrl && upToken)),
  "ratingsConfigured follows either env pair",
);

async function renderPass() {
  const base = process.env.NEOGROUNDS_BASE_URL;
  if (!base) return;
  const paths = ["/neogrounds", "/neogrounds/infinite-end", "/neogrounds/bezel-boy"];
  for (const path of paths) {
    const response = await fetch(`${base}${path}`);
    const html = await response.text();
    ok(response.ok, `renders ${path}`, String(response.status));
    ok(html.includes("THE ULTIMATE GAME FOR A BROWSER") || html.includes("The Infinite End") || html.includes("Bezel Boy"), `${path} has catalog copy`);
  }
  const hub = await (await fetch(`${base}/neogrounds`)).text();
  ok(hub.includes("Rate the pieces. Crown the best. Build the ultimate game together."), "hub pitch is present");
  ok(hub.includes("Aspect lead: OPEN"), "ultimate board shows open leads");
  ok(pendingSlugs.every((slug) => !hub.includes(`/neogrounds/${slug}"`)), "pending games stay off the public hub");
  if (getTodayLiveGames().length > 0) {
    ok(hub.includes(">Today<") || hub.includes("Today"), "Today strip renders when scout rows are live");
    ok(hub.includes("Scout estimate"), "Today strip labels scout estimates");
  } else {
    ok(!hub.includes('id="today-heading"'), "Today strip hides when no live scout games exist");
  }
  const game = await (await fetch(`${base}/neogrounds/infinite-end`)).text();
  ok(game.includes("https://ikosagon.com/infiniteenddemo"), "game page links out to the play URL");
  ok(!game.includes("<iframe"), "game page does not iframe the title");
  if (game.includes("Ratings open soon")) {
    ok(hub.includes("editorial catalog order") || hub.includes("editorial"), "hub falls back to editorial order");
    ok(game.includes("disabled"), "rating controls disable when ratings are closed");
  } else {
    ok(ratingsConfigured(), "open ratings require Redis env vars");
  }
  const missing = await fetch(`${base}/neogrounds/not-a-game`);
  ok(missing.status === 404, "unknown slug is 404");
  const bad = await fetch(`${base}/neogrounds/rate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: "infinite-end", aspect: "visuals", score: 9 }),
  });
  ok(bad.status === 400, "rate route rejects invalid scores");
}

await renderPass();

if (fails.length) {
  console.error(`neogrounds-check: ${pass} passed, ${fails.length} failed`);
  for (const fail of fails) console.error(`  - ${fail}`);
  process.exit(1);
}
console.log(`neogrounds-check: ${pass} passed`);
