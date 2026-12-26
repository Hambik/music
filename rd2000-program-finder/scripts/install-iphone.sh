#!/bin/bash
# Local, development-signed build. Never uploads a build or changes App Store settings.
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
team="${DEVELOPMENT_TEAM:?Set DEVELOPMENT_TEAM to your Apple Developer team ID.}"
bundle="com.hambik.rd2000plusplus.dev"
derived="$HOME/Library/Developer/Xcode/DerivedData/RD2000PlusPlus-Phone"
devices="$(mktemp -d)"
trap 'rm -f "$devices/list.json"; rmdir "$devices"' EXIT
echo "Looking for a paired iPhone. Keep it unlocked and connected by USB."
xcrun devicectl list devices --json-output "$devices/list.json" >/dev/null
udid="$(/usr/bin/python3 - "$devices/list.json" <<'PY'
import json,sys
with open(sys.argv[1]) as src:
    rows=json.load(src)['result']['devices']
phones=[]
for row in rows:
    hw=row.get('hardwareProperties',{})
    link=row.get('connectionProperties',{})
    if hw.get('reality')!='physical' or hw.get('deviceType')!='iPhone': continue
    if link.get('pairingState')!='paired' or not hw.get('udid'): continue
    if link.get('transportType') not in ('wired','usb') and link.get('tunnelState')!='connected': continue
    phones.append((hw['udid'],row.get('deviceProperties',{}).get('name','iPhone')))
if not phones:
    sys.exit('No paired physical iPhone found. Unlock the phone, trust this Mac, then pair in Xcode Device Hub and try again.')
if len(phones)!=1:
    sys.exit('Multiple iPhones found. Disconnect the others or select your iPhone manually in Xcode.')
print('Target device: '+phones[0][1],file=sys.stderr)
print(phones[0][0])
PY
)"
if [[ "${1:-}" == --check ]]; then exit 0; fi
echo "This installs RD-2000++ with a separate test library. Xcode may register the phone and create development signing assets."
read -r -p "Install on this iPhone? [y/N] " answer
[[ "$answer" == y || "$answer" == Y ]] || exit 0
xcodebuild -quiet -project RD2000ProgramFinder.xcodeproj -scheme RD2000ProgramFinder \
  -configuration Debug -destination "platform=iOS,id=$udid" -derivedDataPath "$derived" \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  "DEVELOPMENT_TEAM=$team" "PRODUCT_BUNDLE_IDENTIFIER=$bundle" CODE_SIGN_STYLE=Automatic build
app="$derived/Build/Products/Debug-iphoneos/RD2000ProgramFinder.app"
codesign --verify --strict "$app"
[[ "$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")" == "$bundle" ]]
xcrun devicectl device install app --device "$udid" "$app"
echo "Installed. Open RD-2000++ on the phone and choose Compose with AI."
xcrun devicectl device process launch --device "$udid" "$bundle" || echo "Open RD-2000++ manually after unlocking the phone."
