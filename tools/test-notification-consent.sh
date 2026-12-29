#!/usr/bin/env bash
set -euo pipefail
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
javac -d "$temp" android/NotificationConsent.java tests/NotificationConsentTest.java
java -cp "$temp" rs.monetra.personal.NotificationConsentTest
javac -d "$temp" android/play/PlayCapturePolicy.java tests/PlayCapturePolicyTest.java
java -cp "$temp" rs.monetra.personal.PlayCapturePolicyTest
javac -d "$temp" android/play/BalanceSignal.java tests/BalanceSignalTest.java
java -cp "$temp" rs.monetra.personal.BalanceSignalTest
javac -d "$temp" android/play/PostingTaps.java tests/PostingTapsTest.java
java -cp "$temp" rs.monetra.personal.PostingTapsTest
