#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${ANDROID_HOME:?}" "${BUNDLETOOL:?}" "${GITHUB_RUN_NUMBER:?}" "${GITHUB_SHA:?}"
variant=${PHONE_VARIANT:-full}
case "$variant" in
  full) package=rs.monetra.personal.preview; label="Monetra Test"; version="test";;
  lite) package=rs.monetra.personal.lite.stable; label="Monetra Lite Stable"; version="lite";;
  *) exit 1;;
esac
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/project"
cp -R android public tools dist "$work/project/"
cd "$work/project"
# Keep the Java namespace, isolate Android storage and launcher identity.
sed -i "s/package=\"rs.monetra.personal\"/package=\"$package\"/;s/android:label=\"Monetra\"/android:label=\"$label\"/;" android/AndroidManifest.xml
sed -i 's/android:name="\.MainActivity"/android:name="rs.monetra.personal.MainActivity"/;s/android:name="\.BankListener"/android:name="rs.monetra.personal.BankListener"/' android/AndroidManifest.xml
export KEYSTORE="$work/test.p12"
if [[ "$variant" == lite ]]; then
    source tools/lite-signing.sh
    prepare_lite_signing
else
    STORE_PASSWORD=$(openssl rand -hex 32)
    export STORE_PASSWORD VERSION_CODE="$GITHUB_RUN_NUMBER"
    keytool -genkeypair -alias monetra -keyalg RSA -keysize 3072 -validity 3650 -dname 'CN=Monetra Phone Test' -storetype PKCS12 -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD
fi
printf '%s' "$STORE_PASSWORD" > "$work/password"
CHANNEL=play PHONE_VARIANT="$variant" VERSION_NAME="1.4-$version.$GITHUB_RUN_NUMBER" bash android/build.sh
java -jar "$BUNDLETOOL" build-apks --bundle=out/Monetra.aab --output="$work/test.apks" --mode=universal --ks="$KEYSTORE" --ks-key-alias=monetra --ks-pass="file:$work/password" --key-pass="file:$work/password"
unzip -p "$work/test.apks" universal.apk > out/Monetra.apk
tools="$ANDROID_HOME/build-tools/35.0.0"
"$tools/apksigner" verify --verbose --print-certs out/Monetra.apk | tee out/signature.txt
"$tools/aapt" dump badging out/Monetra.apk > "$work/badging"
grep -F "package: name='$package'" "$work/badging"
grep -F "launchable-activity: name='rs.monetra.personal.MainActivity'" "$work/badging"
if grep -Eq '^application-debuggable|REQUEST_INSTALL_PACKAGES' "$work/badging"; then exit 1; fi
if [[ "$variant" == lite ]]; then
    grep -F "versionCode='$VERSION_CODE'" "$work/badging"
    grep -F "certificate SHA-256 digest: $LITE_CERT_SHA256" out/signature.txt
    java -jar "$BUNDLETOOL" dump manifest --bundle=out/Monetra.aab > "$work/manifest"
    python3 - "$work/manifest" <<'CHECK'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
assert root.get('package') == 'rs.monetra.personal.lite.stable'
assert [x.get('{http://schemas.android.com/apk/res/android}name') for x in root.findall('uses-permission')] == ['android.permission.INTERNET']
assert not root.findall('application/service')
assert not root.findall('application/receiver')
assert not root.findall('queries')
ns = '{http://schemas.android.com/apk/res/android}'
assert root.find('application').get(ns+'label') == 'Monetra Lite Stable'
CHECK
    "$tools/aapt" dump xmltree out/Monetra.apk AndroidManifest.xml > "$work/apk-manifest"
    if grep -E 'BankListener|BankBridge|BIND_NOTIFICATION_LISTENER_SERVICE|READ_SMS|RECEIVE_SMS|ACCESSIBILITY_SERVICE|REQUEST_INSTALL_PACKAGES' "$work/apk-manifest"; then exit 1; fi
    echo "Verified Monetra Lite Stable: no listener or sensitive permissions"
fi
keytool -exportcert -alias monetra -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD > "$work/cert"
grep -F "certificate SHA-256 digest: $(sha256sum "$work/cert" | cut -d' ' -f1)" out/signature.txt
jarsigner -verify -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD out/Monetra.aab monetra
mkdir "$GITHUB_WORKSPACE/phone-test"
cp out/Monetra.{apk,aab} out/signature.txt "$GITHUB_WORKSPACE/phone-test/"
cd "$GITHUB_WORKSPACE/phone-test"
echo "$GITHUB_SHA" > revision.txt
if [[ "$variant" == lite ]]; then
    mv Monetra.apk Monetra-Lite.apk
    mv Monetra.aab Monetra-Lite.aab
    sha256sum Monetra-Lite.apk Monetra-Lite.aab > SHA256SUMS
else
    sha256sum Monetra.apk Monetra.aab > SHA256SUMS
fi
