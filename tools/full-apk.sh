#!/usr/bin/env bash
# Generate one universal APK from the already validated Full AAB.
set -euo pipefail
: "${ANDROID_HOME:?}" "${KEYSTORE:?}" "${STORE_PASSWORD:?}" "${VERSION_CODE:?}" "${VERSION_NAME:?}" "${BUNDLETOOL_JAR:?}"
alias_name=${UPLOAD_ALIAS:-monetra-play}
tools="$ANDROID_HOME/build-tools/36.0.0"
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
printf '%s' "$STORE_PASSWORD" > "$work/pass"
java -jar "$BUNDLETOOL_JAR" build-apks --bundle=out-play/Monetra.aab --output="$work/full.apks" --mode=universal \
  --ks="$KEYSTORE" --ks-key-alias="$alias_name" --ks-pass="file:$work/pass" --key-pass="file:$work/pass"
unzip -p "$work/full.apks" universal.apk > "$work/Monetra.apk"
"$tools/apksigner" verify --verbose --print-certs "$work/Monetra.apk" > out-play/apk-verification.txt
keytool -exportcert -alias "$alias_name" -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD > "$work/cert.der"
digest=$(sha256sum "$work/cert.der" | cut -d' ' -f1)
grep -Fxq "Signer #1 certificate SHA-256 digest: $digest" out-play/apk-verification.txt
"$tools/aapt" dump badging "$work/Monetra.apk" > out-play/qa-badging.txt
grep -F "package: name='rs.monetra.personal' versionCode='$VERSION_CODE' versionName='$VERSION_NAME'" out-play/qa-badging.txt
grep -F "targetSdkVersion:'36'" out-play/qa-badging.txt
unzip -p "$work/Monetra.apk" assets/build.txt | grep -Fq "$GITHUB_SHA"
mv "$work/Monetra.apk" out-play/Monetra.apk
(cd out-play && sha256sum Monetra.apk > Monetra.apk.sha256)
