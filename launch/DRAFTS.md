# Launch drafts

**Status: drafts only. Nothing here has been posted.** Each post needs the maintainer's approval, and each community's self-promotion rules must be checked first (roadmap 7.2).

Facts used below come from the README and the benchmark report. Do not add a figure that is not in a published benchmark.

---

## Reddit (r/webscraping, r/selfhosted, r/SideProject)

**Title:** A free, local desktop app that scans Google Maps tile by tile and can pause and resume

**Body:**

I built a desktop app that searches Google Maps for businesses in an area. It splits the area into a grid, searches each cell, and splits a cell into four when it comes back full. Jobs pause and resume from the last finished tile, and every lead stays on your computer.

- Exports CSV, JSON, NDJSON, and a signed webhook. Google Sheets and HubSpot are optional.
- Each search is classified (ok, empty, consent, rate-limited, CAPTCHA, block page), so you can see why a scan stopped.
- Free, MIT, no account. The builds are not code-signed, so macOS and Windows show a first-launch warning. There is a one-step fix in the install guide.

Scraping Google Maps may breach Google's terms, and this is stated in the README. Source and downloads: github.com/userisaziz/google-maps-leads-scraper

*Before posting: add the benchmark figures only once the benchmark report is public.*

---

## Show HN (only after the benchmark is public)

**Title:** Show HN: A local Google Maps lead scanner that pauses and resumes

**Body:** Same as Reddit, with the benchmark table linked and the trade-offs stated first: unsigned builds, no CAPTCHA solving, and results that vary between runs.

---

## MCP and agent directories

**Name:** Google Maps Leads Scraper
**One line:** Find businesses in an area and export their contact details, run locally, through MCP tools (start, monitor, pause, resume, export).
**Requires:** the desktop app running, with the MCP server turned on in Settings.
**Skill:** `skills/google-maps-leads-scraper/SKILL.md`
