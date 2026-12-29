#!/usr/bin/env bash
# Rebuild the last Full baseline and current PR with one disposable QA signer.
# No production credentials or delivery files are needed to test an update.
set -euo pipefail
[[ "$GITHUB_EVENT_NAME" == pull_request && "$KEYSTORE" == "$RUNNER_TEMP/play-qa.p12" ]]
base=$(git rev-parse HEAD^1)
test "$base" = "1e540b41a23743864cde8339401dbe69da3f6f6bd4877a3dd0f23f0b6a713d5e"
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git archive "$base" | tar -x -C "$work"
(
  cd "$work"
  export GITHUB_SHA="$base" VERSION_CODE=10014 VERSION_NAME=1.4.10014
  npm ci --ignore-scripts --prefer-offline
  VITE_MONETRA_PLAY=1 npm run build
  bash android/build-play.sh
  bash "$root/tools/full-apk.sh"
  mv out-play/Monetra.apk "$RUNNER_TEMP/base-10014.apk"
)
mkdir "$work/next"
cp -R android tools docs dist public "$work/next/"
(
  cd "$work/next"
  export VERSION_CODE=10015 VERSION_NAME=1.4.10015
  bash android/build-play.sh
  bash tools/full-apk.sh
  mv out-play/Monetra.apk "$RUNNER_TEMP/next-10015.apk"
)
