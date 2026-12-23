#!/usr/bin/env bash
set -euo pipefail
umask 077
source tools/lite-signing.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export STORE_PASSWORD="$(openssl rand -hex 24)"
keytool -genkeypair -alias monetra -keyalg RSA -keysize 2048 -validity 2 -dname CN=Fixture -storetype PKCS12 -keystore "$tmp/fixture.p12" -storepass:env STORE_PASSWORD
export KEYSTORE="$tmp/restored.p12"
LITE_CERT_SHA256=$(keytool -exportcert -alias monetra -keystore "$tmp/fixture.p12" -storepass:env STORE_PASSWORD | sha256sum | cut -d' ' -f1)
for GITHUB_RUN_NUMBER in 7 8; do
    LITE_KEYSTORE_B64=$(base64 -w0 "$tmp/fixture.p12")
    prepare_lite_signing
    [[ "$VERSION_CODE" == "10000000$GITHUB_RUN_NUMBER" ]]
done
if (unset LITE_KEYSTORE_B64; prepare_lite_signing) 2>/dev/null; then exit 1; fi
LITE_KEYSTORE_B64=$(base64 -w0 "$tmp/fixture.p12")
LITE_CERT_SHA256=$(printf '%064d' 0)
if prepare_lite_signing 2>/dev/null; then exit 1; fi
echo "Lite signer reuse, increasing version, missing key and wrong identity tests passed."
