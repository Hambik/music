#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname -s)" != Darwin ]]; then
  echo "This check requires the local Mac with Xcode." >&2
  exit 1
fi
command -v xcodebuild >/dev/null || { echo "Install/select Xcode first." >&2; exit 1; }
command -v xcodegen >/dev/null || { echo "Install XcodeGen: brew install xcodegen" >&2; exit 1; }
xcodegen generate
if [[ $# -gt 0 ]]; then
  xcodebuild -project EVEngineSound.xcodeproj -scheme EVEngineSound -destination "$1" CODE_SIGNING_ALLOWED=NO test
else
  xcodebuild -project EVEngineSound.xcodeproj -scheme EVEngineSound -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build-for-testing
  xcodebuild -project EVEngineSound.xcodeproj -scheme EVEngineSound -showdestinations
  echo "To run tests, rerun this script with an available iOS Simulator destination."
fi
