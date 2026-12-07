# Privacy and local data

Back to the [README](../README.md).

This page lists where the app keeps data and every destination it sends data to, as found in the source code. It was checked by reading the code for outbound calls. It was **not** checked with a network capture, so if you need a guarantee, run the app behind a proxy and watch what it sends.

## Where your data lives

Everything is in one folder on your computer:

- macOS and Linux: `~/.gmaps-scraper`
- Windows: your user profile folder, `.gmaps-scraper`

It holds `jobs.db`, `scan.db`, `reviews.db`, `telemetry.db`, the browser identities and any exports you make. The desktop app's command-line helper honours `GMAPS_DATA_DIR`, which changes that folder.

The headless `mapreach` command keeps its own database, at `~/.mapreach/mapreach.db` by default. Use `mapreach --db <file>` to choose another file. It does not read `GMAPS_DATA_DIR`.

To remove your jobs, leads and exports, quit the app and delete that folder.

## Where the app sends requests

| Destination | When | What is sent |
|---|---|---|
| Google Maps (`google.com`, `maps.google.com`) | Every scan | Search queries for each tile, and place pages for details. This is the purpose of the app. |
| Business websites | When email enrichment is on | Requests for the home page, `mailto:` links and contact pages. |
| OpenStreetMap Nominatim (`nominatim.openstreetmap.org`) | When you type a place name instead of a pin | The place name you typed. |
| GitHub | Only when you choose to update, or open the releases page | The app opens the release page in your browser. It does not send anything itself. |
| Google Sheets (`sheets.googleapis.com`) | Only when you set up the Google Sheets exporter | The leads you export. |
| HubSpot (`api.hubapi.com`) | Only when you set up the HubSpot exporter | The leads you export. |
| Your webhook URL | Only when you set up the webhook exporter | The leads you export, signed with your secret. |

Nothing is sent to us, the authors. The app does not have an account, a licence check or an analytics upload.

## Telemetry

`telemetry.db` stores run statistics for the Dashboard, on your computer. The code search found no upload of telemetry. This is a statement about the code, not a network test.

## The local MCP server

When you turn it on, the MCP server listens on `127.0.0.1` only, and requires a bearer token. Other computers on your network cannot reach it.

## Data about businesses

The leads you collect are business contact details from public pages. Exports can contain phone numbers and email addresses. Using them is your responsibility. The README covers the terms and anti-spam rules that apply when you contact businesses.
