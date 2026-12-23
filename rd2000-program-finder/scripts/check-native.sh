#!/bin/sh
set -eu
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcrun swiftc -module-cache-path /private/tmp/rd2000-swift-modules RD2000ProgramFinder/NativeComposerProtocol.swift tests/ios/ComposerProtocolTests.swift -o /private/tmp/rd2000-composer-tests
/private/tmp/rd2000-composer-tests ios/compose-contract.json
xcrun swiftc -module-cache-path /private/tmp/rd2000-swift-modules RD2000ProgramFinder/NativeMIDINoteLedger.swift tests/ios/MIDINoteLedgerTests.swift -o /private/tmp/rd2000-midi-tests
/private/tmp/rd2000-midi-tests
xcrun swiftc -module-cache-path /private/tmp/rd2000-swift-modules RD2000ProgramFinder/NativeComposerProtocol.swift RD2000ProgramFinder/ChatGPTProtocol.swift tests/ios/ChatGPTProtocolTests.swift -o /private/tmp/rd2000-chatgpt-tests
/private/tmp/rd2000-chatgpt-tests ios/compose-contract.json
