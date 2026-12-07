# Code audit

Status of each feature in the roadmap, checked against the code on `main`. Each row says whether the feature **exists**, is **partial**, or is **missing**, with the file where it lives. Items marked *not checked* were not verified and need a look before anyone plans work on them.

This is a grep-level audit, not a full review. "Exists" means the code path is present; it does not mean it is tested or correct.

## Scraping core

| Feature | Status | Where |
|---|---|---|
| Tile grid and split into four when full | exists | `app/src/main/scraper/grid.ts`, `app/src/main/scraper/strategy.ts`, `rust/mapreach/src/geo.rs` |
| Per-tile states | partial | Both engines use the same five tile statuses: `queued`, `scanning`, `ok`, `empty`, `failed`. Electron: `app/src/main/store/scan-store.ts` (`FINISHED_TILE_STATUSES = {ok, empty}`). Rust: `rust/mapreach/src/store.rs`, `scan.rs`. Retries are counted in `attempts`, not as a status. The roadmap's `retrying`, `blocked` and `skipped` states do not exist as tile statuses. |
| Checkpoint (SQLite, resumable) | exists | `app/src/main/store/scan-store.ts`, `rust/mapreach/src/store.rs` |
| Atomic checkpoint writes | partial | Transactions are used in `app/src/main/store/jobs.ts`, `reviews.ts`, `scan-store.ts`. Crash-recovery tests not checked. |
| Corrupt-checkpoint detection | missing | No check found. |
| Job concurrency limit ("Scans at once") | exists | `app/src/main/scraper/slot-queue.ts` (with tests), Settings in `app/src/renderer/components/plugins-settings.tsx` |
| Adaptive concurrency (grow on success, halve on block) | missing | No adaptive logic found. `slot-queue.ts` is a fixed FIFO limit. |
| Backoff with jitter | partial | `app/src/main/scraper/cell-search.ts`, `rust/mapreach/src/search.rs` |
| HTTP fallback to browser per blocked tile | not checked | |
| Block classification (ok, empty, consent, 429, CAPTCHA, block page, network) | exists | Search classification in `app/src/main/scraper/` and `rust/mapreach/src/` (not traced file by file) |

## Data fields

| Feature | Status | Where |
|---|---|---|
| `place_id` | exists | `app/src/main/scraper/entry.ts`, `app/src/main/store/jobs.ts` |
| CID | exists | `app/src/main/scraper/entry.ts`, `engine.ts` |
| `plus_code` | exists | `app/src/main/scraper/entry.ts`, `rust/mapreach/src/place.rs` |
| `timezone` | exists | `app/src/main/scraper/entry.ts`, `rust/mapreach/src/place.rs` |
| `price_range` | exists | `app/src/main/scraper/entry.ts`, `rust/mapreach/src/place.rs` |
| `reviews_per_rating` | exists | `app/src/main/scraper/entry.ts` |
| `owner_claimed` | missing | No match. |
| `business_status` | missing | No match. |
| CSV export (42 columns) | exists | `CSV_HEADERS` in `app/src/main/scraper/entry.ts` |
| Popular times, extended reviews | missing | Deferred in the roadmap. |

## Email and website enrichment

| Feature | Status | Where |
|---|---|---|
| `mailto:` extraction | exists | `app/src/main/scraper/website-scraper.ts`, `email-job.ts` |
| Contact page crawl | not checked | |
| Cloudflare-protected email decoding | exists | `app/src/main/scraper/http-enrich.ts`, `rust/mapreach/src/enrich.rs` |
| http/https and www retries | not checked | |
| Filter for no-reply and junk addresses | missing | No match for `noreply` or `no-reply` filtering. |
| Wrong-business website guard | not checked | |
| `website_fetch_status` column | missing | No match. |
| MX lookup, disposable-domain check, role-based labels | missing | No match. |
| Technology signals (Google Ads tag, Meta pixel, Shopify, Wix, WordPress) | missing | No match for the signature patterns. |
| Lead score | missing | No match. |
| Cross-scan deduplication (`first_seen`, `last_seen`) | partial | `first_seen` exists in `app/src/main/store/reviews.ts`. No cross-scan lead dedupe found. |

## Automation and distribution

| Feature | Status | Where |
|---|---|---|
| Electron desktop app | exists | `app/` |
| Headless Rust CLI | exists | `rust/mapreach/src/main.rs` (subcommands `scan`, `resume`, `jobs`, `export`) |
| Local MCP server (127.0.0.1, bearer token) | exists | `app/src/main/mcp/http-server.ts`, `app/src/main/mcp/tools.ts` |
| MCP tools | exists | `app/src/main/mcp/tools.ts`. Registers `list_jobs`, `get_job`, `query_leads`, `list_plugins`, `export_leads`, `list_campaigns`, `get_campaign`, `plan_campaign`, `campaign_coverage`, `export_campaign`, `start_scan`, `pause_job`, `cancel_job`, `resume_job`, `start_campaign`, `pause_campaign`, and more. |
| `create_search_job` | partial | Covered by `start_scan`. |
| `get_job_statistics` | missing | No match. |
| REST API (`/api/v1/...`) | missing | No match. |
| Dockerfile | missing | None in the repo. |
| Agent Skill (`SKILL.md`) | missing | None in the repo. |
| Code signing, notarization | missing | Unsigned builds. See `docs/INSTALL-TROUBLESHOOTING.md`. |
| Checksums in releases | missing | Release assets listed on GitHub do not include checksum files. |

## Repository hygiene

| Item | Status | Where |
|---|---|---|
| LICENSE (MIT) | exists | `LICENSE` |
| CONTRIBUTING, CODE_OF_CONDUCT, CHANGELOG | exists | repo root |
| SECURITY.md | missing (added in this PR) | |
| Issue and PR templates | missing (added in this PR) | |
| Discussions, good-first-issue labels | not in repo | GitHub settings, to be done by a maintainer |
| `docs/PRIVACY.md` | missing | |

## Decisions still open

- **Name.** The app is "Google Maps Leads Scraper"; the Rust crate and binary are `mapreach`; old releases up to v2.3.0 were named MapReach. Not a code question.
- **Windows signing.** Pending SignPath application.
- **macOS signing and notarization.** Needs a paid Apple Developer account.

## Issues to file from this audit

Each partial or missing item above becomes a GitHub issue with files to change, tests, and acceptance criteria. Those issues are not filed by this PR.
