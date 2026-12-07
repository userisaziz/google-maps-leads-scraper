# Benchmarks

The framework for the coverage benchmark (roadmap M2). It defines how runs are set up and how results are measured. It does not run any scraper itself: runs happen on a maintainer's machine, following the same settings each time.

## What is in this folder

| Path | Purpose |
|---|---|
| `config/setups.example.json` | The areas, keyword, setups and run count. Copy it to `config/setups.json` and edit. |
| `scripts/summarize.py` | Reads each run's CSV export and prints coverage metrics. Standard library only. |
| `scripts/test_summarize.py` | Unit tests for the summariser. |
| `fixtures/` | Small synthetic CSVs for trying the summariser. They are not real business data. |
| `raw/` | Exports from real runs. **Not committed** (see below). |
| `results/` | Summary JSON from `summarize.py --json`. Safe to commit. |
| `reports/` | Dated write-ups. |

## Method

- **Areas.** Two areas, one dense and one sparse, with the same keyword. Both are set in the config.
- **Settings.** Same machine, network and day for every setup. Record the commit hash of this repository and of every other tool.
- **Setups.** Our Quick, Standard and Deep strategies; the Rust engine; the gosom tool (default and grid mode, in Docker). Each is listed in the config with its exact settings.
- **Runs.** Each setup runs **twice** per area. Report both results; do not drop the one that looks worse.
- **Enrichment.** Run with and without website enrichment. Email crawling dominates run time, so the two must be reported separately.
- **Metrics.**
  - Rows exported and unique places (`place_id`, then `cid`, then name and address).
  - Duplicate percentage.
  - Share of unique places with a website, a phone and an email.
  - Wall time, when recorded.
  - **Recall** is measured against the union of every setup's unique places in the same area. It is not measured against an assumed total. Google's own counts vary by about 20 places between identical runs, so do not read small gaps as wins.

## Running the summary

```bash
python3 benchmarks/scripts/summarize.py --run-dir benchmarks/raw/
python3 benchmarks/scripts/summarize.py --run-dir benchmarks/raw/ --json > benchmarks/results/2026-12-dense.json
python3 -m unittest discover -s benchmarks/scripts
```

Name each export `<setup>__<area>__<run>.csv`, for example `ours-quick__dense__1.csv`. The summariser refuses files with other names, so a mislabelled run cannot be silently mixed in.

## Privacy: why raw CSVs are not committed

The roadmap asked for raw CSVs to be published. They are not, yet. Each export contains business names, phone numbers and email addresses collected from public pages. Publishing them would republish personal contact data, and that should be a decision a maintainer makes on purpose.

What is committed is the summary JSON, the config, and the commit hashes. If raw data is ever published, it should be aggregated or pseudonymised first, and the decision recorded in `reports/`.

`benchmarks/raw/` is ignored by git for that reason.

## Access rules

These apply to every run:

- No CAPTCHA solving. A block means the run stops and is recorded as blocked.
- Keep the default request rates. Do not raise them to finish faster.
- Do not run the same area repeatedly in a short window to get a better median.
