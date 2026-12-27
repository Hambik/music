#!/bin/sh
set -eu
base="${SRCROOT}"
dest="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/Web"
mkdir -p "$dest/data"
# Remove build 1 resources left by incremental Xcode builds.
rm -f "$dest/Apache.txt" "$dest/vendor/pdf.min.js" "$dest/vendor/pdf.worker.min.js" "$dest/vendor/PDFJS-LICENSE"
for item in phone.html midi-clock.js library-backup.js sync.html rhythm-catalog.js rhythm-tab.js native-sounds.js compose-tab.js tone-tab.js sounds-tab.js; do
  cp "$base/$item" "$dest/$item"
done
cp "$base/data/program-categories.json" "$dest/data/"
cp "$base/ios/native-bridge.js" "$dest/"
cp "$base/ios/native.css" "$dest/"
cp "$base/ios/review/Privacy.md" "$base/ios/review/Support.md" "$base/ios/review/Notices.md" "$dest/"
cp "$base/../LICENSE" "$dest/GPL.txt"
cp "$base/ios/compose-contract.json" "$dest/"

if [ "${CONFIGURATION}" = "Debug" ]; then cp "$base/ios/smoke.js" "$base/ios/persistence-check.js" "$base/ios/sync-smoke.js" "$dest/"; fi
