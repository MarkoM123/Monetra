#!/usr/bin/env bash
# Build a Play-only Android App Bundle. Never distribute the QA-signed bundle.
set -euo pipefail
: "${ANDROID_HOME:?}" "${KEYSTORE:?}" "${STORE_PASSWORD:?}" "${BUNDLETOOL_JAR:?}" "${VERSION_CODE:?}"
code=$VERSION_CODE
[[ "$code" =~ ^[1-9][0-9]{0,8}$ ]]
tools="${ANDROID_HOME}/build-tools/36.0.0"
platform="${ANDROID_HOME}/platforms/android-36/android.jar"
test -f "$platform"
test -s dist/index.html
test -s public/privacy.html
# Fail if the Vite build was not explicitly prepared for Play.
test -s dist/play-channel.txt
grep -qx 'monetra-play' dist/play-channel.txt
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{res/drawable-nodpi,res/xml,classes,base/dex,base/manifest}
mkdir -p "$work/res/drawable" "$work/gen"
cp android/play/monetra_notice.xml "$work/res/drawable/"
cp android/extraction.xml "$work/res/xml/"
cp public/512.png "$work/res/drawable-nodpi/icon.png"
cp -R dist "$work/assets"
echo "Full · $(date -u +%FT%TZ) · ${GITHUB_SHA:-local}" > "$work/assets/build.txt"
rm -f "$work/assets/release.der" "$work/assets/sw.js" "$work/assets/play-channel.txt"
python3 tools/render-play-privacy.py --check --assets "$work/assets"
"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link --custom-package rs.monetra.personal --java "$work/gen" --proto-format -o "$work/proto.apk" -I "$platform" \
  --manifest android/play/AndroidManifest.xml --version-code "$code" \
  --version-name "${VERSION_NAME:-1.3.$code}" -A "$work/assets" "$work/resources.zip"
unzip -q "$work/proto.apk" -d "$work/base"
mv "$work/base/AndroidManifest.xml" "$work/base/manifest/AndroidManifest.xml"
rm -rf "$work/base/META-INF"
# Compile only Play's distribution class. Direct installer and Release parser are excluded.
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" \
  -d "$work/classes" "$work/gen/rs/monetra/personal/R.java" android/MainActivity.java android/Vault.java android/play/*.java
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/base/dex" "$work"/classes/rs/monetra/personal/*.class
(cd "$work/base" && zip -q -r "$work/base.zip" .)
mkdir -p out-play
java -jar "$BUNDLETOOL_JAR" build-bundle --modules="$work/base.zip" --output="$work/unsigned.aab"
jarsigner -keystore "$KEYSTORE" -storetype PKCS12 -storepass:env STORE_PASSWORD -keypass:env STORE_PASSWORD \
  -sigalg SHA256withRSA -digestalg SHA-256 -signedjar out-play/Monetra.aab "$work/unsigned.aab" "${UPLOAD_ALIAS:-monetra-play}"
jarsigner -verify out-play/Monetra.aab
java -jar "$BUNDLETOOL_JAR" validate --bundle=out-play/Monetra.aab
java -jar "$BUNDLETOOL_JAR" dump manifest --bundle=out-play/Monetra.aab --module=base > out-play/manifest.xml
python3 tools/check-play-bundle.py out-play/Monetra.aab out-play/manifest.xml
keytool -printcert -jarfile out-play/Monetra.aab > out-play/upload-certificate.txt
(cd out-play && sha256sum Monetra.aab > Monetra.aab.sha256)
