# Neogrounds game list

`games.json` is the curated catalog for `/neogrounds`. Only entries with `"status": "live"` render on the hub, game pages, and sitemap.

## Fields

| Field | Meaning |
| --- | --- |
| `slug` | URL id for `/neogrounds/[slug]` |
| `title` | Display name |
| `url` | The game's own play URL (Neogrounds links out; v1 does not iframe) |
| `creator` | Credit line |
| `creatorUrl` | Credit link |
| `description` | Short blurb in our own words |
| `tags` | Short labels |
| `tools` | Tools used, if known |
| `screenshot` | Optional image URL or site path. Omit or leave empty for the placeholder |
| `addedAt` | ISO timestamp |
| `source` | Where the entry was found |
| `status` | `"live"` or `"pending"` |

Do not invent third-party games. Seed entries are titles we own.

## Approval workflow

1. A daily bot opens a pull request that **adds** new finds as `"status": "pending"`. Pending rows stay off the public site.
2. Shawn reviews the PR, flips approved rows to `"status": "live"`, and merges.
3. After merge, live games appear on `/neogrounds` and `/neogrounds/[slug]`.

Removal or a creator claiming a page: mail [shawn@ikosagon.com](mailto:shawn@ikosagon.com).

## Ratings

Anonymous aspect ratings (1–5) live in Upstash Redis when `KV_REST_API_URL` / `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are set. Without those vars the site still builds; the widget reads "Ratings open soon" and leaderboards use the editorial order of this file.
