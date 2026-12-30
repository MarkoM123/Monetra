#!/usr/bin/env bash
# Only an ephemeral Linux PR runner and the disposable Full APK.
set -euo pipefail
[[ "${GITHUB_EVENT_NAME:-}" == pull_request && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
test -f core-qa/Full.apk
test -c /dev/kvm
image='system-images;android-35;google_apis;x86_64'
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
export ANDROID_AVD_HOME="$RUNNER_TEMP/monetra-smoke"
mkdir -p "$ANDROID_AVD_HOME"
sdkmanager --install "emulator" "$image" > "$RUNNER_TEMP/sdk.log" || { tail -c 900 "$RUNNER_TEMP/sdk.log"; exit 1; }
echo no | avdmanager create avd --name monetra35 --package "$image" --device pixel_5
acl=0
cleanup() {
  if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; fi
  if [[ "$acl" == 1 ]]; then sudo setfacl -x "u:$(id -un)" /dev/kvm; fi
}
trap cleanup EXIT
if [[ ! -w /dev/kvm ]]; then
  sudo setfacl -m "u:$(id -un):rw" /dev/kvm
  acl=1
fi
export ANDROID_SERIAL=emulator-5554
emulator -avd monetra35 -port 5554 -no-window -no-boot-anim -no-snapshot -no-audio -gpu swiftshader_indirect -cores 2 -memory 2048 > "$RUNNER_TEMP/avd.log" 2>&1 &
pid=$!
for _ in {1..90}; do
  if ! kill -0 "$pid" 2>/dev/null; then tail -c 1800 "$RUNNER_TEMP/avd.log"; exit 1; fi
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then break; fi
  sleep 2
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb install core-qa/Full.apk
package=rs.monetra.personal
check_welcome() {
  for _ in {1..9}; do
    sleep 2
    if timeout 15 adb shell uiautomator dump /sdcard/window.xml >/dev/null &&
      adb exec-out cat /sdcard/window.xml > "$RUNNER_TEMP/view.xml" &&
      grep -Fq "package=\"$package\"" "$RUNNER_TEMP/view.xml" &&
      grep -Eqi 'Dobro došli|Welcome' "$RUNNER_TEMP/view.xml"; then
      adb shell pidof "$package" >/dev/null
      return 0
    fi
  done
  echo 'Expected the onboarding UI on a new virtual phone'
  adb shell dumpsys activity activities | grep -m2 'ResumedActivity' || true
  adb logcat -b crash -d -t 24
  return 1
}
open_app() {
  adb shell am start -W -n "$package/.MainActivity" | grep -F 'Status: ok'
  check_welcome
}
open_app
echo 'PASS Android 35 Full QA install and first WebView screen'
adb shell input keyevent KEYCODE_HOME
sleep 2
open_app
echo 'PASS Android resume after Home'
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
adb shell settings put system font_scale 1.3
check_welcome
adb shell settings put system user_rotation 0
check_welcome
echo 'PASS Android configuration change and large text'
adb shell am force-stop "$package"
open_app
echo 'PASS Android cold process restart'

if [[ "$GITHUB_HEAD_REF" == monetra/biometrics-10017 ]]; then
  python3 tests/android-upgrade.py
fi

bash tests/posting-qa.sh run
