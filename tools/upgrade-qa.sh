#!/usr/bin/env bash
# Rebuild the last Full baseline and current PR with one disposable QA signer.
# No production credentials or delivery files are needed to test an update.
set -euo pipefail
[[ "$GITHUB_EVENT_NAME" == pull_request && "$KEYSTORE" == "$RUNNER_TEMP/play-qa.p12" ]]
base=$(git rev-parse HEAD^1)
test "$base" = "35b69fb36a13660d9153c9c990fee7b821d48705719ce94baa5f6d2ced6bf5a8"
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive "$base" | tar -x -C "$work"
(
  cd "$work"
  export GITHUB_SHA="$base" VERSION_CODE=10015 VERSION_NAME=1.4.10015
  npm ci --ignore-scripts --prefer-offline
  VITE_MONETRA_PLAY=1 npm run build
  bash android/build-play.sh
  bash "$root/tools/full-apk.sh"
  mv out-play/Monetra.apk "$RUNNER_TEMP/base-10015.apk"
)
mkdir "$work/next"
cp -R android tools docs dist public "$work/next/"
(
  cd "$work/next"
  export VERSION_CODE=10016 VERSION_NAME=1.4.10016
  bash android/build-play.sh
  bash tools/full-apk.sh
  mv out-play/Monetra.apk "$RUNNER_TEMP/next-10016.apk"
)
