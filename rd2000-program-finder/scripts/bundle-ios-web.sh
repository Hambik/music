#!/bin/sh
set -eu
base="${SRCROOT}"
dest="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/Web"
mkdir -p "$dest/data"
for item in phone.html sync.html rhythm-catalog.js rhythm-tab.js native-sounds.js compose-tab.js tone-tab.js sounds-tab.js; do
  cp "$base/$item" "$dest/$item"
done
cp "$base/data/program-categories.json" "$dest/data/"
cp "$base/ios/native-bridge.js" "$dest/"
cp "$base/ios/native.css" "$dest/"
cp "$base/ios/review/Privacy.md" "$base/ios/review/Support.md" "$base/ios/review/Notices.md" "$dest/"
cp "$base/../LICENSE" "$dest/GPL.txt"
cp "$base/ios/vendor/PDFJS-LICENSE" "$dest/Apache.txt"
cp "$base/ios/compose-contract.json" "$dest/"
mkdir -p "$dest/vendor"
cp "$base/ios/vendor/"* "$dest/vendor/"

if [ "${CONFIGURATION}" = "Debug" ]; then cp "$base/ios/smoke.js" "$base/ios/persistence-check.js" "$base/ios/sync-smoke.js" "$dest/"; fi
