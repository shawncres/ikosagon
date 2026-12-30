# Neogrounds game list

`games.json` is the curated catalog for `/neogrounds`. Only entries with `"status": "live"` render on the hub, game pages, and sitemap.

The daily scout writes this same extended JSON. Extra scout fields are optional so older rows keep validating. This README is the authoritative field list.

## Required fields

| Field | Meaning |
| --- | --- |
| `slug` | Unique kebab-case URL id for `/neogrounds/[slug]` |
| `title` | Display name |
| `url` | The game's own play URL (`https`). Neogrounds links out; v1 does not iframe |
| `creator` | Credit line |
| `creatorUrl` | Credit link (`https`) |
| `description` | Short blurb in our own words |
| `tags` | Short labels |
| `tools` | Tools used, if known. Empty array is allowed |
| `screenshot` | Optional image URL (`https`) or site path. Omit or leave `""` for the placeholder |
| `addedAt` | ISO timestamp in UTC (`...Z`) |
| `source` | Where the entry was found |
| `status` | `"live"` or `"pending"` |

## Optional scout fields

| Field | Meaning |
| --- | --- |
| `category` | `"space"` or `"adjacent"` |
| `firstSeenAt` | ISO timestamp when the scout first saw the game |
| `verified` | `{ playable, checkedAt, device, mobileOk }` (`mobileOk` may be `null`) |
| `media` | `[{ type: "image"\|"video"\|"gif", url, from }]` with `https` URLs |
| `links` | `[{ label, url }]` extra outbound links |
| `signals` | `{ likes, reposts, replies, itchRatings, redditUpvotes, views, hoursSinceFirstPost }` numbers or `null` |
| `popularity` | `{ score 0-100, engagementNorm, velocityNorm, buzzQuality, craft, craftWhy }` |
| `buzz` | `[{ quote, author, url, sentiment: "pos"\|"mixed"\|"neg" }]` |
| `scoutAspects` | `{ core, feel, visuals, audio, story, ui, novelty }` integers 1–5. These are scout estimates, never mixed with public ratings |
| `hook` | One-line mechanic hook |

Do not invent third-party games. Seed entries we own may omit the scout fields.

## Today strip

`/neogrounds` shows a Today strip of **live** scout games (rows with `popularity`, `hook`, `scoutAspects`, or `firstSeenAt`). It uses the UTC day of the latest live scout `addedAt`, falls back to the last 7 days, sorts by `popularity.score` descending, and hides when that list is empty. Pending rows never appear.

## Approval workflow

1. A daily bot opens a pull request that **adds** new finds as `"status": "pending"`, using the fields above.
2. Shawn reviews the PR, flips approved rows to `"status": "live"`, and merges.
3. After merge, live games appear on `/neogrounds` and `/neogrounds/[slug]`.

Removal or a creator claiming a page: mail [shawn@ikosagon.com](mailto:shawn@ikosagon.com).

## Ratings

Anonymous aspect ratings (1–5) live in Upstash Redis when `KV_REST_API_URL` / `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are set. Without those vars the site still builds; the widget reads "Ratings open soon" and leaderboards use the editorial order of this file.

Catalog checks: `npm run check:neogrounds` (unique kebab slugs, https URLs, popularity score in range).
