#!/usr/bin/env bash
set -eu
umask 077
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
export VERSION_NAME=1.2.0 VERSION_CODE=112 MINIMUM_CODE=110 MANDATORY=false RELEASE_NOTES=Test
export METADATA_KEY_FILE="$d/test.pem"
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:prime256v1 -out "$METADATA_KEY_FILE"
openssl pkey -in "$METADATA_KEY_FILE" -pubout -outform DER -out "$d/public"
printf sample > "$d/sample"
node tools/release.mjs sign "$d/sample" "$d/public" "$d/meta"
node tools/release.mjs verify "$d/sample" "$d/public" "$d/meta"
compiler=(javac)
if [[ -n "${ECJ:-}" ]]; then compiler=(java -jar "$ECJ" -17); fi
"${compiler[@]}" -d "$d" android/Release.java tests/ReleaseTest.java
java -cp "$d" rs.monetra.personal.ReleaseTest "$d/meta" "$d/public"
