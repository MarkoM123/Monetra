# Incident response

1. Suspend releases and Pages deployment, isolate signing access and preserve revision hashes, audit events and signed artifacts without user financial data.
2. For suspected repository compromise, revoke sessions and tokens, review contributors, Actions workflows, environments, DNS and releases against an independent known-good copy. Remove untrusted caches and rebuild on clean runners.
3. For metadata or APK key exposure, halt signing. Notify users through independent channels to avoid updates. Investigate both custodians separately. Never assume deleting a public asset revokes downloaded copies. Use reviewed transition procedures or an independently distributed recovery build.
4. For device loss, revoke notification access if possible, protect the OS account, recover the last verified encrypted backup and reconcile missed entries. For data corruption stop writes and preserve the original profile. Never clear storage as a first response.
5. Publish higher-version remediation only after repeat validation, independent approval and device testing. Document root cause and prevention. Recheck the live feed and headers.
