#!/usr/bin/env bash
# Rebuild the last Full baseline and current PR with one disposable QA signer.
# No production credentials or delivery files are needed to test an update.
set -euo pipefail
[[ "$GITHUB_EVENT_NAME" == pull_request && "$KEYSTORE" == "$RUNNER_TEMP/play-qa.p12" ]]
base=$(git rev-parse HEAD^1)
test "$base" = "13e80241617d018236082c8f5cbabdeaaee5d552a86549aa2385089f46d94bc5"
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive "$base" | tar -x -C "$work"
(
  cd "$work"
  export GITHUB_SHA="$base" VERSION_CODE=10013 VERSION_NAME=1.3.10013
  npm ci --ignore-scripts --prefer-offline
  VITE_MONETRA_PLAY=1 npm run build
  bash android/build-play.sh
  bash "$root/tools/full-apk.sh"
  mv out-play/Monetra.apk "$RUNNER_TEMP/base-10013.apk"
)
mkdir "$work/next"
cp -R android tools docs dist public "$work/next/"
(
  cd "$work/next"
  export VERSION_CODE=10014 VERSION_NAME=1.4.10014
  bash android/build-play.sh
  bash tools/full-apk.sh
  mv out-play/Monetra.apk "$RUNNER_TEMP/next-10014.apk"
)
