#!/usr/bin/env bash
# Disposable Android emulator on the hosted Linux runner. Never target a physical device.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
export ANDROID_USER_HOME="$HOME/.android"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
mkdir -p android/out/checks
out=android/out/checks
if [ -e /dev/kvm ] && [ ! -w /dev/kvm ]; then sudo setfacl -m "u:$(whoami):rw" /dev/kvm; fi
image='system-images;android-34;default;x86_64'
sdkmanager "emulator" "$image" > "$out/sdk.log"
echo no | avdmanager create avd --force -n wxcQA -k "$image" --device pixel_5
avdmanager list avd
if ! test -f "$ANDROID_AVD_HOME/wxcQA.ini"; then
  ini="$(find "$HOME" -name wxcQA.ini -print -quit)"
  test -n "$ini"
  export ANDROID_AVD_HOME="$(dirname "$ini")"
fi
emulator -list-avds
export ANDROID_SERIAL=emulator-5556
emulator -avd wxcQA -port 5556 -no-snapshot -no-window -no-audio -no-boot-anim -gpu swiftshader_indirect -no-metrics > "$out/boot.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for n in $(seq 1 100); do
  kill -0 "$pid" || { tail -20 "$out/boot.log";exit 1; }
  if [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" = 1 ];then break;fi
  sleep 2
done
adb shell input keyevent 82
# Dismiss Android's first-use fullscreen information on this disposable emulator.
adb shell settings put secure immersive_mode_confirmations confirmed
curl -LsS -o /dev/null -w 'Game site %{http_code} %{size_download}\n' https://mawruemdota.github.io/WXC-Knockout/ || true
adb shell ping -c 1 -W 2 mawruemdota.github.io || true
adb shell date
adb install -r WXC-Knockout.apk
pkg=ph.lupon.wxcknockout
run() {
 adb shell am start -W -n "$pkg/.GameActivity"
 sleep "$1"
 adb shell dumpsys activity activities | grep -m1 'mResumedActivity' || true
 adb shell dumpsys window | grep -m2 -E 'mCurrentFocus|mFocusedApp' || true
 adb exec-out screencap -p > "$out/$2.png"
 adb shell uiautomator dump /sdcard/window.xml >/dev/null || true
 adb exec-out cat /sdcard/window.xml > "$out/$2.xml" || true
 grep -Eo 'text="[^"]+"|content-desc="[^"]+"' "$out/$2.xml" | head -28 || true
 adb shell pidof "$pkg" || { adb logcat -d -s AndroidRuntime:E chromium:E | tail -32;exit 1; }
}
run 20 online
adb logcat -d -s AndroidRuntime:E chromium:E WebViewFactory:I ConnectivityService:I WXC:I | tail -25 | cut -c 1-210 || true
adb shell am force-stop "$pkg"
adb shell svc wifi disable
adb shell svc data disable
adb shell pm clear "$pkg"
run 13 offline
# Android WebView can omit the DOM from uiautomator. Verify the rendered
# landscape screen and navigate using guest pixels on the fixed Pixel 5.
for mode in online offline; do
 grep -q 'rotation="[13]"' "$out/$mode.xml"
 grep -q "$pkg" "$out/$mode.xml"
 test "$(stat -c%s "$out/$mode.png")" -gt 140000
done
adb shell input tap 1220 599
sleep 2
adb exec-out screencap -p > "$out/menu.png"
adb shell input tap 1220 535
sleep 2
adb exec-out screencap -p > "$out/roster.png"
adb shell input tap 1485 669
sleep 1
adb shell input tap 1230 1000
sleep 1
adb shell input tap 1230 1000
sleep 8
adb exec-out screencap -p > "$out/game.png"
adb shell pidof "$pkg"
test "$(stat -c%s "$out/roster.png")" -gt 240000
