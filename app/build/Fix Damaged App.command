#!/bin/bash
# Clears the macOS quarantine flag on Google Maps Leads Scraper so Gatekeeper
# stops calling it "damaged". Only touches this one app; nothing else is changed.

APP_NAME="Google Maps Leads Scraper.app"
HERE="$(cd "$(dirname "$0")" && pwd)"
FOUND=0

for DIR in "/Applications" "$HOME/Applications" "$HERE"; do
  TARGET="$DIR/$APP_NAME"
  if [ -d "$TARGET" ]; then
    FOUND=1
    if xattr -cr "$TARGET"; then
      echo "Fixed: $TARGET"
    else
      echo "Could not change $TARGET. Try: sudo xattr -cr \"$TARGET\""
    fi
  fi
done

if [ "$FOUND" -eq 0 ]; then
  echo "Google Maps Leads Scraper was not found in Applications."
  echo "Drag the app from this disk image to Applications, then double-click this file again."
fi

echo ""
echo "You can close this window and open the app normally."
