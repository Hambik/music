#!/bin/sh
# Usage: sh scripts/check-ios.sh <booted simulator UUID>
set -eu
: "${1:?Pass a booted iPhone simulator UUID}"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
simulator="$1"
derived="${RD2000_DERIVED_DATA:-/private/tmp/rd2000-derived-data}"
xcodebuild -project RD2000ProgramFinder.xcodeproj -scheme RD2000ProgramFinder -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO build > /private/tmp/rd2000-build.log 2>&1
xcrun simctl terminate "$simulator" com.hambik.rd2000plusplus >/dev/null 2>&1 || true
xcrun simctl install "$simulator" "$derived/Build/Products/Debug-iphonesimulator/RD2000ProgramFinder.app"
container="$(xcrun simctl get_app_container "$simulator" com.hambik.rd2000plusplus data)"
for stage in smoke sync-smoke persistence-check chatgpt-callback; do
  case "$stage" in smoke) argument=--smoke-test;; sync-smoke) argument=--sync-test;; persistence-check) argument=--persistence-check;; chatgpt-callback) argument=--chatgpt-callback-test;; esac
  result="$container/Documents/ios-$stage-result.json"
  rm -f "$result"
  xcrun simctl launch "$simulator" com.hambik.rd2000plusplus "$argument"
  python3 - "$result" "$stage" <<'PY'
import json, pathlib, sys, time
p=pathlib.Path(sys.argv[1])
for attempt in range(90):
    if p.exists(): break
    time.sleep(.5)
else: raise SystemExit('Simulator checks did not finish within 45 seconds')
data=json.loads(p.read_text()); print(json.dumps(data,indent=2))
result=data.get('result',data)
if data.get('error') or result.get('error') or not result.get('checks') or any(not c['passed'] for c in result['checks']):
    raise SystemExit('Simulator checks failed')
pathlib.Path('/private/tmp/rd2000-'+sys.argv[2]+'-result.json').write_text(json.dumps(data,indent=2))
PY
  if [ "$stage" = smoke ]; then xcrun simctl io "$simulator" screenshot /private/tmp/rd2000-smoke.png; fi
  xcrun simctl terminate "$simulator" com.hambik.rd2000plusplus
 done
xcrun simctl launch "$simulator" com.hambik.rd2000plusplus
