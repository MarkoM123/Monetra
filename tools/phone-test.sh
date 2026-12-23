#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${ANDROID_HOME:?}" "${BUNDLETOOL:?}" "${GITHUB_RUN_NUMBER:?}" "${GITHUB_SHA:?}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/project"
cp -R android public tools dist "$work/project/"
cd "$work/project"
# Keep the Java namespace, isolate Android storage and launcher identity.
sed -i 's/package="rs.monetra.personal"/package="rs.monetra.personal.preview"/;s/android:label="Monetra"/android:label="Monetra Test"/;s/android:name="\.MainActivity"/android:name="rs.monetra.personal.MainActivity"/;s/android:name="\.BankListener"/android:name="rs.monetra.personal.BankListener"/' android/AndroidManifest.xml
export KEYSTORE="$work/test.p12"
STORE_PASSWORD=$(openssl rand -hex 32)
export STORE_PASSWORD
printf '%s' "$STORE_PASSWORD" > "$work/password"
keytool -genkeypair -alias monetra -keyalg RSA -keysize 3072 -validity 3650 -dname 'CN=Monetra Test' -storetype PKCS12 -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD
CHANNEL=play VERSION_NAME="1.2-test.$GITHUB_RUN_NUMBER" VERSION_CODE="$GITHUB_RUN_NUMBER" bash android/build.sh
java -jar "$BUNDLETOOL" build-apks --bundle=out/Monetra.aab --output="$work/test.apks" --mode=universal --ks="$KEYSTORE" --ks-key-alias=monetra --ks-pass="file:$work/password" --key-pass="file:$work/password"
unzip -p "$work/test.apks" universal.apk > out/Monetra.apk
tools="$ANDROID_HOME/build-tools/35.0.0"
"$tools/apksigner" verify --verbose --print-certs out/Monetra.apk | tee out/signature.txt
"$tools/aapt" dump badging out/Monetra.apk > "$work/badging"
grep -F "package: name='rs.monetra.personal.preview'" "$work/badging"
grep -F "launchable-activity: name='rs.monetra.personal.MainActivity'" "$work/badging"
if grep -Eq '^application-debuggable|REQUEST_INSTALL_PACKAGES|android.permission.INTERNET' "$work/badging"; then exit 1; fi
keytool -exportcert -alias monetra -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD > "$work/cert"
grep -F "certificate SHA-256 digest: $(sha256sum "$work/cert" | cut -d' ' -f1)" out/signature.txt
jarsigner -verify -keystore "$KEYSTORE" -storepass:env STORE_PASSWORD out/Monetra.aab monetra
mkdir "$GITHUB_WORKSPACE/phone-test"
cp out/Monetra.{apk,aab} out/signature.txt "$GITHUB_WORKSPACE/phone-test/"
cd "$GITHUB_WORKSPACE/phone-test"
echo "$GITHUB_SHA" > revision.txt
sha256sum Monetra.apk Monetra.aab > SHA256SUMS
