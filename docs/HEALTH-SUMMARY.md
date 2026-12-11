# Run Health Summary

Back to the [README](../README.md).

Every job can produce a data-quality report from the data it already stored. It is computed when asked, not saved, so it is always up to date for a paused or finished job.

## What it reports

| Field | Meaning |
|---|---|
| `tilesTotal` | Base-grid tiles in the job. |
| `tilesScanned` | Base-grid tiles that finished (`ok` or `empty`). |
| `avgResultsPerTile` | Results summed over finished tiles, divided by `tilesScanned`. |
| `leadsTotal` | Businesses found. |
| `missingPhonePct` | Share of leads with no phone, counting phones found on their website. |
| `missingWebsitePct` | Share of leads with no website listed. |
| `duplicatesSkipped` | Times the scan saw a business it already had. Each sighting counts once. |
| `skippedLeads` | Leads found but not finished, so their website was never checked. Usually a paused or interrupted job. |
| `flaggedLeads` | Finished leads whose website could not be read: blocked, not found, HTTP error, unreachable, invalid URL, not HTML, or browser failure. Check these by hand before outreach. |
| `completenessScore` | For each lead, the share of four fields filled (title, address, phone, website), averaged over all leads, 0 to 100. Every field has the same weight. |

## Limits

- `duplicatesSkipped` counts from the version that added it. Jobs run earlier show 0 even if they had duplicates.
- The score uses four fields. It does not check that a phone number is valid or that an email is deliverable.
- A zero-lead job reports zeros, not errors.

## Where it lives

- Definitions and the calculation: `app/src/main/store/health-summary.ts`.
- Storage and the duplicate counter: `app/src/main/store/scan-store.ts` (`healthSummary`, and the `job_counters` table).
- IPC: `scrape:health`, exposed to the renderer as `getJobHealth`.
