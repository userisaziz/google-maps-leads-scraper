---
name: google-maps-leads-scraper
description: Find businesses in an area from Google Maps and collect their contact details, using the local Google Maps Leads Scraper. Use when the user asks for leads, a list of businesses in a city or area, or emails and phone numbers from Google Maps.
---

# Google Maps Leads Scraper

Runs a local scan of Google Maps for businesses matching keywords in an area, optionally visits each business website for email addresses, and exports the leads as CSV, JSON or NDJSON. Everything stays on the user's machine.

## Before you start

- Scraping Google Maps may breach Google's terms. Tell the user this once, then continue with the task.
- Do not send contact details anywhere the user has not asked for.
- Never solve CAPTCHAs. If a scan reports a block, pause it and tell the user. Do not retry in a loop.
- Do not contact any business on the user's behalf. Only collect the data.

## Two ways to run it

**1. MCP tools (desktop app running).** The app's local MCP server exposes these tools:

| Tool | Use |
|---|---|
| `start_scan` | Start a scan. Give `keywords` and either `location` or `lat` and `lon`. Returns a job id. |
| `get_job` | Check progress of a job. |
| `list_jobs` | List jobs. |
| `pause_job`, `resume_job`, `cancel_job` | Control a running job. |
| `query_leads` | Read leads from a job. |
| `export_leads` | Export a job with `csv`, `json`, `ndjson`, or a remote exporter. |
| `list_plugins` | See which exporters are available. |

**2. Headless CLI (`mapreach`, no desktop app).**

```bash
mapreach scan --keyword "dentist" --lat 25.08 --lon 55.14 --radius 2000
mapreach jobs
mapreach resume <job-id>
mapreach export <job-id> leads.csv --format csv
```

Add `--json` for one JSON object per event, which is easier to parse. Add `--no-enrich` to skip visiting websites. Add `--max-minutes N` to pause a scan automatically.

## Workflow

1. **Confirm the area.** Ask for a place name or coordinates, and a radius. Keep the radius small at first.
2. **Run a small validation scan first.** Use one keyword, a radius of 1 to 3 km, and the `standard` strategy. Check the result is sensible before scaling up.
3. **Monitor.** Poll `get_job` (or read `jobs` in the CLI) every few minutes rather than in a tight loop.
4. **Handle pauses and blocks.** If a job is paused or blocked, report the reason and wait for the user to decide whether to resume. Do not raise the request rate to get past a block.
5. **Export** with `export_leads` or `mapreach export`, then tell the user the file path.
6. **Report** the counts: places found, with a website, with a phone, with an email.

## Errors

- *Desktop app not running:* the MCP tools will not connect. Ask the user to open the app, or use the CLI.
- *Bad coordinates or radius:* the tools validate ranges (radius 100 m to 50 km). Correct and retry once.
- *Blocked or CAPTCHA:* pause, report, stop.
