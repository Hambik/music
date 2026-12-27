#!/bin/sh
# From rd2000-program-finder, give a new output path, plus a team ID or --unsigned.
set -eu
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
archive="${1:?Pass a new .xcarchive path}"
team="${2:?Pass a team ID or --unsigned}"
case "$archive" in *.xcarchive) ;; *) echo 'Use a .xcarchive extension' >&2; exit 1;; esac
if [ -e "$archive" ]; then echo "Archive already exists at $archive" >&2; exit 1; fi
if [ "$team" = --unsigned ]; then
  set -- CODE_SIGNING_ALLOWED=NO
else
  set -- "DEVELOPMENT_TEAM=$team" -allowProvisioningUpdates
fi
node scripts/update-compose-contract.cjs --check
xcodebuild -project RD2000ProgramFinder.xcodeproj -scheme RD2000ProgramFinder \
  -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath "${RD2000_DERIVED_DATA:-/private/tmp/rd2000-release}" \
  -archivePath "$archive" "$@" archive
app="$archive/Products/Applications/RD2000ProgramFinder.app"
plutil -lint "$app/Info.plist" "$app/PrivacyInfo.xcprivacy"
test "$(plutil -extract CFBundleDisplayName raw "$app/Info.plist")" = 'RD-2000++'
for file in phone.html midi-clock.js library-backup.js sync.html native-bridge.js native.css compose-contract.json data/program-categories.json Support.md Privacy.md Notices.md GPL.txt; do
  test -s "$app/Web/$file" || { echo "Missing $file" >&2; exit 1; }
done
for file in vendor/pdf.min.js vendor/pdf.worker.min.js Apache.txt smoke.js sync-smoke.js persistence-check.js; do test ! -e "$app/Web/$file"; done
if [ "$team" = --unsigned ]; then
  echo 'Unsigned archive inspected. Distribution requires a new signed archive.'
else
  codesign --verify --strict "$app"
fi
