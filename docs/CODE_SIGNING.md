# Code signing policy

Back to the [README](../README.md).

This is the policy for signing the app's release builds. It is written for the SignPath Foundation application (roadmap 1.3), which asks for a public policy page.

## Current state

- **Windows:** the installer is not signed. Windows SmartScreen warns on first run. See [Installation troubleshooting](INSTALL-TROUBLESHOOTING.md).
- **macOS:** the builds are not signed or notarized. Gatekeeper refuses them until the quarantine flag is cleared.
- **Linux:** the AppImage is not signed. Checksums are published with each release (see below).

## Plan

1. **Windows:** sign releases through SignPath Foundation if the application is approved. Only releases built by the repository's release workflow are signed.
2. **macOS:** signing and notarization need a paid Apple Developer account. Not planned until download numbers justify the cost.
3. **Checksums:** every release publishes `SHA256SUMS-<platform>.txt`, one file per platform, next to its installers. Verify a download with `shasum -a 256 -c` (macOS, Linux) or `certutil -hashfile <file> SHA256` (Windows).

## Who can sign

- A release is triggered by pushing a `v*` tag. Only accounts with write access to the repository can do that.
- Signing keys and tokens are stored as repository secrets, never in the code.
- A signing request is made by a maintainer and approved by the SignPath project.

## What is signed

Only the installers and the app binaries produced by the release workflow from this repository's source at the tagged commit.

## Reporting a problem

If a release file does not match its published checksum, or a signature is wrong, do not install it. Report it through the [security policy](../SECURITY.md).
