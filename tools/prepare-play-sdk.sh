#!/usr/bin/env bash
set -euo pipefail
: "${ANDROID_HOME:?}" "${RUNNER_TEMP:?}"
if [[ ! -x "$ANDROID_HOME/build-tools/36.0.0/aapt2" || ! -f "$ANDROID_HOME/platforms/android-36/android.jar" ]]; then
  "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" 'platforms;android-36' 'build-tools;36.0.0'
fi
# Official Google bundletool 1.18.3 binary and digest, as published by GitHub release API.
jar="$RUNNER_TEMP/bundletool-1.18.3.jar"
curl --proto '=https' --tlsv1.2 --fail --silent --show-error --location \
  'https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar' -o "$jar"
printf '%s  %s\n' 'a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29' "$jar" | sha256sum -c -
echo "BUNDLETOOL_JAR=$jar" >> "$GITHUB_ENV"
