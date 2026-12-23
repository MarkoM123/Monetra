# Update protocol

The first secure build must be delivered manually with the existing APK signature. Legacy installations lack a verifier. Production builds receive a reviewed P-256 SPKI DER asset at build time. Without the pin the updater reports unconfigured and does no networking. Check on foreground at most once per day automatically or on demand in Settings. A device that stays closed does not check. No funds or notifications are sent. The host sees routine network metadata.

The feed is https://github.com/MarkoM123/Monetra/releases/latest/download/monetra.signed. Maximum 8192 bytes. Two standard Base64 fields separated by one period, no trailing newline. First field is the exact UTF-8 payload. Second is a DER ECDSA SHA-256 signature of that payload. Fields are LF-separated, in order:

1. monetra-v1
2. rs.monetra.personal
3. dotted version name
4. strictly positive code
5. minimum supported code
6. issue epoch seconds
7. exclusive expiry epoch seconds (maximum 31 days)
8. true or false for mandatory
9. byte length (up to 100 MB)
10. lowercase SHA-256
11. exact https://github.com/MarkoM123/Monetra/releases/download/vVERSION/Monetra.apk
12. single-line notes, maximum 512 characters

The HTTPS client allows one 302/307 hop to the GitHub release asset origin and path. Reject unrecognized redirects. Highest seen code and digest persist locally. A mandatory notice also appears below minimum support. Offline access and backup remain available, with no forced device installation. Publish higher codes for fixes. Expired feeds require fresh metadata. Local clock and device state are assumptions. Withholding updates or rolling back local preferences on a compromised device remains possible.

The user confirms before downloading. Unknown-source approval may require returning and checking again. Private staging, strict length and digest, package, current certificate, name and version checks precede PackageInstaller. Session bytes are checked again. The explicit mutable callback is required for OS status extras and targets a non-exported receiver. Installer rejection/cancellation leaves the original ledger intact by design. Next resume checks installed identity. Retry starts over. Process death can leave a private cache file or OS session until retry or OS cleanup. No resume-range protocol. Verify live redirects, prompts and installed state on devices before shipping.
