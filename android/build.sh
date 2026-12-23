#!/usr/bin/env bash
# Run after npm run build, from the repository root.
set -euo pipefail
: "${KEYSTORE:?Set KEYSTORE to a PKCS12 file with alias monetra}"
: "${STORE_PASSWORD:?Set STORE_PASSWORD}"
tools=${BUILD_TOOLS:-"$ANDROID_HOME/build-tools/35.0.0"}
platform=${ANDROID_JAR:-"$ANDROID_HOME/platforms/android-35/android.jar"}
code=${VERSION_CODE:-1}
[[ "$code" =~ ^[1-9][0-9]{0,8}$ ]]
test -s dist/index.html
mkdir -p out
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{res/drawable-nodpi,classes}
mkdir -p "$work/res/xml"
cp android/extraction.xml "$work/res/xml/"
cp -R dist "$work/assets"
rm -f "$work/assets/release.der"
if [[ -n "${RELEASE_PUBLIC_DER:-}" ]]; then cp "$RELEASE_PUBLIC_DER" "$work/assets/release.der"; fi
cp public/512.png "$work/res/drawable-nodpi/icon.png"
"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -o "$work/app.apk" -I "$platform" --manifest android/AndroidManifest.xml \
    --version-code "$code" --version-name "${VERSION_NAME:-1.1.$code}" -A "$work/assets" "$work/resources.zip"
compiler=(javac)
if [[ -n "${ECJ:-}" ]]; then compiler=(java -jar "$ECJ"); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" -d "$work/classes" android/*.java
"$tools/d8" --min-api 26 --lib "$platform" --output "$work" "$work"/classes/rs/monetra/personal/*.class
(cd "$work" && zip -q app.apk classes.dex)
"$tools/zipalign" -f 4 "$work/app.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$KEYSTORE" --ks-key-alias monetra --ks-pass env:STORE_PASSWORD \
    --v4-signing-enabled false --out out/Monetra.apk "$work/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs out/Monetra.apk
"$tools/zipalign" -c 4 out/Monetra.apk
"$tools/aapt" dump badging out/Monetra.apk > "$work/check"
grep -F "package: name='rs.monetra.personal'" "$work/check"
grep -F "launchable-activity: name='rs.monetra.personal.MainActivity'" "$work/check"
diff -u <(printf "%s\n" android.permission.INTERNET android.permission.REQUEST_INSTALL_PACKAGES) <(awk -F"'" "/^uses-permission:/{print \$2}" "$work/check" | sort)
(cd out && sha256sum Monetra.apk > Monetra.apk.sha256)
