#!/usr/bin/env bash
# Standalone instrumentation signed only with the PR's temporary key.
set -euo pipefail
[[ "${GITHUB_EVENT_NAME:-}" == pull_request && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
apk="$RUNNER_TEMP/posting-test.apk"
pkg=rs.monetra.personal
case "${1:-}" in
  build)
    [[ "$KEYSTORE" == "$RUNNER_TEMP/play-qa.p12" ]]
    tools="$ANDROID_HOME/build-tools/36.0.0"
    platform="$ANDROID_HOME/platforms/android-36/android.jar"
    work=$(mktemp -d)
    trap 'rm -rf "$work"' EXIT
    cat > "$work/AndroidManifest.xml" <<XML
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$pkg.postingtest">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="36"/>
  <application android:label="Monetra QA" android:allowBackup="false" android:testOnly="true"/>
  <instrumentation android:name=".LockProbe" android:targetPackage="$pkg"/>
  <instrumentation android:name=".PostingProbe" android:targetPackage="$pkg"/>
</manifest>
XML
    "$tools/aapt2" link -I "$platform" --manifest "$work/AndroidManifest.xml" -o "$work/probe.apk"
    javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform" -d "$work" tests/PostingProbe.java tests/LockProbe.java
    "$tools/d8" --min-api 26 --lib "$platform" --output "$work" "$work"/rs/monetra/personal/postingtest/*.class
    (cd "$work" && zip -q probe.apk classes.dex)
    "$tools/zipalign" -f 4 "$work/probe.apk" "$work/aligned.apk"
    "$tools/apksigner" sign --ks "$KEYSTORE" --ks-key-alias monetra-play --ks-pass env:STORE_PASSWORD --out "$apk" "$work/aligned.apk"
    ;;
  run)
    [[ "$ANDROID_SERIAL" == emulator-5554 && "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
    trap 'adb uninstall "$pkg.postingtest" >/dev/null || true' EXIT
    adb install -t "$apk"
    # Test closing the UI normally. Force-stop explicitly suppresses background
    # work on Android until the user launches the package again.
    adb shell input keyevent KEYCODE_HOME
    adb shell am kill "$pkg"
    adb shell pm grant "$pkg" android.permission.RECEIVE_SMS
    adb shell pm grant "$pkg" android.permission.POST_NOTIFICATIONS
    timeout 130 adb shell am instrument -w "$pkg.postingtest/.PostingProbe" | tee "$RUNNER_TEMP/posting-evidence.txt"
    grep -Fq 'PASS posting without Activity' "$RUNNER_TEMP/posting-evidence.txt"
    ;;
  *) exit 2 ;;
esac
