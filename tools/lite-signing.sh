#!/usr/bin/env bash
# Sourced by the isolated Lite build. Never substitute a new signing key.
prepare_lite_signing() {
    : "${LITE_KEYSTORE_B64:?Configure the Lite signing key first}"
    : "${STORE_PASSWORD:?Configure the Lite password first}"
    : "${LITE_CERT_SHA256:?Configure the pinned Lite certificate first}"
    [[ "$LITE_CERT_SHA256" =~ ^[a-f0-9]{64}$ ]] || return 1
    printf '%s' "$LITE_KEYSTORE_B64" | base64 -d > "$KEYSTORE" || return 1
    unset LITE_KEYSTORE_B64
    local digest
    digest=$(keytool -exportcert -keystore "$KEYSTORE" -storetype PKCS12 -alias monetra -storepass:env STORE_PASSWORD | sha256sum | cut -d' ' -f1) || return 1
    if [[ "$digest" != "$LITE_CERT_SHA256" ]]; then
        echo "Lite certificate mismatch. Restore the original Lite signing key." >&2
        return 1
    fi
    [[ "$GITHUB_RUN_NUMBER" =~ ^[1-9][0-9]{0,7}$ ]] || return 1
    export VERSION_CODE=$((100000000 + GITHUB_RUN_NUMBER))
}
