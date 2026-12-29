#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Set ANDROID_HOME}}"
tools=$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d | grep -E '/[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1)
platform="$sdk/platforms/android-35/android.jar"
if [ ! -f "$platform" ]; then sdkmanager "platforms;android-35"; fi
rm -rf out
mkdir -p out/classes out/assets
cp ../index.html out/assets/index.html
"$tools/aapt2" compile --dir res -o out/res.zip
"$tools/aapt2" link -A out/assets --manifest AndroidManifest.xml -I "$platform" --min-sdk-version 26 --target-sdk-version 35 -o out/game.apk out/res.zip
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform" -d out/classes src/ph/lupon/wxcknockout/GameActivity.java
"$tools/d8" --release --min-api 26 --lib "$platform" --output out out/classes/ph/lupon/wxcknockout/*.class
(cd out && zip -q game.apk classes.dex)
"$tools/zipalign" -f -p 4 out/game.apk out/unsigned.apk
"$tools/aapt" dump badging out/unsigned.apk
sha256sum out/unsigned.apk
