# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: go to the repository's **Security** tab and choose **Report a vulnerability**. Include what you found, the version or commit, and the steps to reproduce it.

We aim to reply within 7 days and to agree a fix and disclosure date with you.

## Supported versions

Only the latest release receives fixes.

## Scope

Relevant reports include:

- The local MCP server on `127.0.0.1` (bearer token handling, host checks).
- Data handling in `~/.gmaps-scraper` and exports.
- Electron security settings and IPC between the renderer and the main process.
- The release and download pipeline.

Automated access to Google Maps may breach Google's terms; that is a usage question, not a vulnerability, and is covered in the README.
