#!/usr/bin/env bash
# Run after npm run build, from the repository root.
set -euo pipefail
: "${KEYSTORE:?Set KEYSTORE to a PKCS12 file with alias monetra}"
: "${STORE_PASSWORD:?Set STORE_PASSWORD}"
tools=${BUILD_TOOLS:-"$ANDROID_HOME/build-tools/35.0.0"}
platform=${ANDROID_JAR:-"$ANDROID_HOME/platforms/android-35/android.jar"}
code=${VERSION_CODE:?Set a reviewed VERSION_CODE}
: "${VERSION_NAME:?Set VERSION_NAME}"
channel=${CHANNEL:-direct}
[[ "$channel" == direct || "$channel" == play ]]
[[ "$code" =~ ^[1-9][0-9]{0,8}$ ]]
test -s dist/index.html
mkdir -p out
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{res/drawable-nodpi,classes}
mkdir -p "$work/res/xml"
cp android/extraction.xml "$work/res/xml/"
native=android
flags=()
if [[ "$channel" == play ]]; then
    : "${BUNDLETOOL:?Set BUNDLETOOL to a verified bundletool jar}"
    native="$work/play"
    python3 tools/play-source.py "$native" "${PHONE_VARIANT:-full}"
    flags+=(--proto-format)
fi
cp -R dist "$work/assets"
rm -f "$work/assets/release.der"
if [[ "$channel" == direct && -n "${RELEASE_PUBLIC_DER:-}" ]]; then cp "$RELEASE_PUBLIC_DER" "$work/assets/release.der"; fi
cp public/512.png "$work/res/drawable-nodpi/icon.png"
"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -o "$work/app.apk" -I "$platform" "${flags[@]}" --manifest "$native/AndroidManifest.xml" \
    --version-code "$code" --version-name "${VERSION_NAME:-1.1.$code}" -A "$work/assets" "$work/resources.zip"
compiler=(javac)
if [[ -n "${ECJ:-}" ]]; then compiler=(java -jar "$ECJ"); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform:$tools/core-lambda-stubs.jar" -d "$work/classes" "$native"/*.java
"$tools/d8" --min-api 26 --lib "$platform" --output "$work" "$work"/classes/rs/monetra/personal/*.class
if [[ "$channel" == play ]]; then
    mkdir -p "$work/module"/{manifest,dex}
    (cd "$work/module"
     unzip -q ../app.apk
     mv AndroidManifest.xml manifest/
     mv ../classes.dex dex/
     zip -qr ../base.zip manifest dex assets res resources.pb)
    java -jar "$BUNDLETOOL" build-bundle --modules="$work/base.zip" --output="$work/app.aab"
    jarsigner -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD "$work/app.aab" monetra
    jarsigner -verify "$work/app.aab"
    java -jar "$BUNDLETOOL" validate --bundle="$work/app.aab"
    cp "$work/app.aab" out/Monetra.aab
    (cd out && sha256sum Monetra.aab > Monetra.aab.sha256)
    exit 0
fi
(cd "$work" && zip -q app.apk classes.dex)
"$tools/zipalign" -f 4 "$work/app.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$KEYSTORE" --ks-key-alias monetra --ks-pass env:STORE_PASSWORD \
    --v4-signing-enabled false --out out/Monetra.apk "$work/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs out/Monetra.apk
"$tools/zipalign" -c 4 out/Monetra.apk
"$tools/aapt" dump badging out/Monetra.apk > "$work/check"
grep -F "package: name='rs.monetra.personal'" "$work/check"
grep -F "versionCode='$code' versionName='$VERSION_NAME'" "$work/check"
if grep -q '^application-debuggable' "$work/check"; then exit 1; fi
grep -F "launchable-activity: name='rs.monetra.personal.MainActivity'" "$work/check"
diff -u <(printf "%s\n" android.permission.INTERNET android.permission.REQUEST_INSTALL_PACKAGES) <(awk -F"'" "/^uses-permission:/{print \$2}" "$work/check" | sort)
(cd out && sha256sum Monetra.apk > Monetra.apk.sha256)
