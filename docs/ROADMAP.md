# Roadmap: Google Maps Leads Scraper

**Repository:** github.com/userisaziz/google-maps-leads-scraper
**Planning period:** 7 Dec 2026 to 31 Jan 2027 (8 weeks)
**Goal:** a reliable, local-first lead engine with a desktop app, a headless CLI, a local REST API and agent support.

This plan is scoped to what one maintainer can finish in eight weeks. Items cut from the earlier draft are listed in [Deferred](#deferred).

## Read this first

- **"10/10" is not a measurable score.** Here it means: a public, reproducible benchmark; an install with no unexplained warnings; headless use; and outside people using it.
- **Competitor figures are estimates.** Star counts and claims about other projects come from public pages on specific dates. Re-check them before publishing any comparison.
- **Scores are estimates.** The scorecard below is the maintainer's judgement, not a measurement.
- **Current state** is checked in [AUDIT.md](AUDIT.md), which marks every feature as exists, partial or missing.

## Scorecard (estimates)

| Area | Now (est.) | Target |
|---|---|---|
| Coverage | ~7 | Benchmark on three areas, with gaps explained |
| Speed | ~5 | Places per minute and resource use published for both engines |
| Reliability | ~7 | Crash recovery tested; block rate stated |
| Data quality | ~5 | Email hygiene; 50-lead manual check |
| Install and trust | ~3 | Checksums; Windows signing decided; install steps tested |
| Automation | ~6 | Headless binary; Docker image; local REST API; agent skill |
| Docs and proof | ~6 | Benchmark page with raw data; verified comparison table |
| Community | ~1 | Issues answered within 48 hours; outside contributors |

## Execution rules

1. Audit before building. Do not duplicate existing code.
2. Do not add a feature without a user problem it solves.
3. Do not trade reliability for speed.
4. Do not claim superiority without a reproducible benchmark.
5. Keep the desktop app working throughout.
6. Keep responsibilities of the Electron app and the Rust engine clearly separate.
7. Every long-running job must be resumable.
8. Keep data local by default. Make integrations optional.
9. Write parser and checkpoint tests before changing that code.
10. Ship small releases roughly every two weeks.
11. **Access rules.** No CAPTCHA solving. When blocked, pause and back off. Keep conservative default rates. The README keeps the warning that scraping Google Maps may breach Google's terms.

## Decisions taken

Recorded so they can be reversed. Each one is reversible in the repo; none needs an account.

| Item | Decision | Reason |
|---|---|---|
| 1.2 Name | Product stays **Google Maps Leads Scraper**. The headless CLI and binary stay **`mapreach`**, documented as the engine. The crate is not renamed. | Repo, website, release artefacts and app metadata already use the product name. The desktop shell may call `mapreach --json`, so the binary name must not change. |
| 2.2 Raw benchmark CSVs | Stay git-ignored. Only summary JSON is committed. | Raw exports contain business phone numbers and emails. |
| 5.3 REST API | Built into Rust as `mapreach serve`, so it ships in the Docker image. | One engine, one binary, one image. |
| 1.3 SignPath, Apple signing | Not decided here. Need an account. | Blocked on the maintainer. |
| Benchmark runs, live scans, public posts | Not run autonomously. | Live Google traffic on a personal IP carries terms-of-service risk, and posts are public. |

## Priorities

- **P0:** needed for the goal. Do first.
- **P1:** important. Do if P0 is on track.
- **P2:** later.

## Milestones

Milestones overlap on purpose: the benchmark runs in the background while data work starts.

| Milestone | Window | Priority |
|---|---|---|
| M1 Foundation | 7 to 13 Dec | P0 |
| M2 Benchmark | 14 to 27 Dec | P0 |
| M3 Data quality (core) | 21 Dec to 3 Jan | P0 |
| M4 Reliability and trust | 28 Dec to 10 Jan | P1 |
| M5 Headless, Docker, minimal REST | 4 to 17 Jan | P1 |
| M6 Agent skill | 18 to 24 Jan | P1 |
| M7 Launch | 25 to 31 Jan | P1 |

### First two weeks

- **7 to 8 Dec:** code audit ([AUDIT.md](AUDIT.md)). Done in this PR.
- **9 to 11 Dec:** decide the name; fix README claims; apply to SignPath; repository hygiene.
- **12 to 15 Dec:** benchmark framework and first runs.
- **16 to 20 Dec:** benchmark runs; start parser fixtures.

---

## M1. Foundation (7 to 13 Dec)

### 1.1 Code audit (P0): done

[AUDIT.md](AUDIT.md). Each partial or missing item becomes its own GitHub issue, with files to change, tests and acceptance criteria.

### 1.2 Pick one name (P0)

The app says "Google Maps Leads Scraper". The Rust crate and binary are `mapreach`. Releases up to v2.3.0 used MapReach in their file names. Decide one permanent name, then update the README, website, app metadata, release file names and screenshots. Keep a redirect note for the old name.

**Done when:** one name in every place, and every download link still works.

### 1.3 Apply to SignPath Foundation (P0)

Do this in week 1. Approval can take about a week and can be declined. Fallback: clear unsigned-install instructions (already in `docs/INSTALL-TROUBLESHOOTING.md`).

**Done when:** application submitted, and the fallback is recorded.

### 1.4 README review (P0)

Keep the demo, the five-step usage and the strategies. Then:

- Keep only comparison rows that can be checked against the code.
- Add a benchmark section, filled in at M2.
- Add a privacy and local-data statement. Say "no telemetry" only after checking the code: telemetry is written to a local `telemetry.db`, and no outbound call was found in the audit.
- Add known limits.

**Done when:** a new reader understands the product within 30 seconds, and every claim is true.

### 1.5 Repository hygiene (P1)

- `SECURITY.md`, issue templates and a pull request template. **Done in this PR.**
- Enable GitHub Discussions and label five to ten good first issues. *Needs a maintainer in the GitHub settings.*
- SHA-256 checksums with every release (M4).

### 1.6 Docs review (P1)

Review `docs/FEATURES.md`, `ARCHITECTURE.md`, `INSTALL-TROUBLESHOOTING.md` and `BUILDING.md`. Add `docs/PRIVACY.md`.

---

## M2. Benchmark (14 to 27 Dec)

The most important milestone. Every other claim depends on it.

### 2.1 Framework (P0)

Create `benchmarks/` with a README, config, scripts, raw data, results and reports. Cover the Quick, Standard and Deep strategies, the Rust engine, and gosom's tool in Docker (default and grid mode). Add the omkarcloud app only if its terms allow automated runs. Skip paid actors for now.

### 2.2 Coverage (P0)

- **Scope cut:** two areas (one dense, one sparse), not three. Same keyword, machine, network and day. Each setup run **twice**, not three times, and report both results.
- Metrics: total records, unique places (place_id, then CID), duplicate percentage, share with website, phone and email, and wall time.
- Measure recall against the union of all tools' results, not an imagined total.
- Run with and without website enrichment, because email crawling dominates run time.

### 2.3 Speed and resources (P1)

Places per minute, time per tile, peak RAM and CPU. Report the Electron app and the Rust engine separately.

### 2.4 Report (P0)

A dated table in the README with commit hashes and links to raw CSVs and scripts. Report losses too, and file issues for them.

**Done when:** raw CSVs are public, the setup can be reproduced, and no performance claim is unsupported.

---

## M3. Data quality, core only (21 Dec to 3 Jan)

The goal is better leads, not just more leads.

### 3.1 Field gaps (P0)

The audit found `owner_claimed` and `business_status` missing. Add them if Google returns them reliably. Keep new fields nullable.

### 3.2 Email hygiene (P0)

- Filter invalid addresses, no-reply inboxes and tracking tokens (missing today).
- Add `website_fetch_status`: `success`, `timeout`, `blocked`, `invalid_url`, `not_found`, `unsupported`, `parse_error` (missing today).
- Retry http/https and www variants (not checked yet).

### 3.3 Parser fixtures (P0)

Save real Google responses and website pages as fixtures so parser and email tests run offline in CI. Write them before changing parser code.

**Done when:** a 50-lead hand-checked sample shows an email-valid rate at or above gosom's on the same leads, and the fixtures run in CI.

### 3.4 Cross-scan deduplication (P0)

`place_id` is the key, CID is secondary. Add `first_seen`, `last_seen` and "new since last scan". A business found in several campaigns is not exported as new twice.

### Deferred from M3

Email validation (MX, disposable domains), technology signals, and the lead score are moved to after launch. See [Deferred](#deferred).

---

## M4. Reliability and trust (28 Dec to 10 Jan)

### 4.1 Per-tile states (P0, verify first)

Unify the tile state names across the Electron app and the Rust engine. A failed tile must never invalidate completed ones.

### 4.2 Checkpoint integrity (P0)

Crash-recovery tests; detect a corrupt checkpoint and say so, rather than failing silently.

### 4.3 Adaptive concurrency (P1, if time allows)

Currently a fixed limit ("Scans at once"). Growing and shrinking the limit on block signals is a larger change; start it only if M2 shows blocks are the bottleneck.

### 4.4 Windows signing (P0)

If SignPath approves, wire it into the release workflow. If not, use the fallback. Either way, publish checksums and test the install on a clean Windows machine.

### 4.5 macOS and Linux (P1)

Keep the AppImage; add checksums. macOS signing and notarization need a paid Apple Developer account. Keep the quarantine instructions until download numbers justify the cost.

### 4.6 Packages (P1)

winget or Scoop first.

**Done when:** a new user installs by following documented steps without an unexplained warning.

---

## M5. Headless, Docker, minimal REST (4 to 17 Jan)

### 5.1 Headless CLI (P0)

The Rust binary already has `scan`, `resume`, `jobs` and `export`. Add JSON config, structured logs, exit codes and progress output.

### 5.2 Docker (P0)

Multi-stage Dockerfile; data volume; configuration from environment variables; non-root user; publish ports on `127.0.0.1` by default. Report the real image size.

### 5.3 Minimal REST API (P0)

- Bind to `127.0.0.1` by default. Require a bearer token. No CORS by default. Public exposure goes behind a TLS reverse proxy, documented.
- Endpoints: `POST /api/v1/jobs`, `GET /api/v1/jobs/{id}`, `POST /api/v1/jobs/{id}/pause|resume|cancel`, `GET /api/v1/jobs/{id}/download`, `GET /api/v1/health`.
- Publish an OpenAPI file with examples and error codes.

**Scope cut:** one job queue with the existing concurrency limit. No priorities or worker pools.

**Done when:** a developer runs the engine in Docker, submits a job over REST and downloads the results without opening the desktop app.

---

## M6. Agent skill (18 to 24 Jan)

### 6.1 MCP tools (P1)

The MCP server already covers most of the list. Add `get_job_statistics` if it is useful. Document the existing tools.

### 6.2 Agent Skill (P0)

Create `skills/google-maps-leads-scraper/` with `SKILL.md` and examples. The skill should run a small test scrape first, monitor, pause, resume, fetch and export, and state the terms-of-service note.

**Validate `npx skills add userisaziz/google-maps-leads-scraper` on a clean machine before advertising it.**

---

## M7. Launch (25 to 31 Jan)

- README, demo GIF and video, benchmark report, install tutorial.
- Channels in order: dev.to (already published), then Reddit (check each community's self-promotion rules), then Show HN only after the benchmark is public and the Windows install is settled, then MCP and agent directories.
- Share real benchmark results. Never buy stars.

**Goal, not prediction:** 100 genuine stars by 31 January.

---

## Continuous checks

- **Every pull request:** Rust and Node tests, TypeScript checks, lint, parser fixture tests, exporter tests, dependency vulnerability checks.
- **Scheduled:** parser regression on fixtures; documentation link checks.
- **Live canary (optional):** a small daily smoke test. Open an issue if extraction drops below 90 percent. Stop when access is restricted.

---

## Deferred

Moved out of the eight-week window:

- Email validation (MX lookup, disposable domains, role-based labels) and SMTP verification.
- Technology signals (ad tags, CMS detection) as extra columns.
- Lead scoring, including the "agency opportunity" profile.
- Popular times and extended reviews.
- Homebrew Cask and macOS notarization, until downloads justify the cost.
- Job priorities and worker pools.
- Postgres and Kubernetes modes.
- Make.com templates and any hosted version.
- Android. An optional track would reuse the Rust engine; decide after M2 and M3.
