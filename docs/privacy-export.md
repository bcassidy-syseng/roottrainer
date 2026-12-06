# RTPRIV-08A — self-service personal data export

Adds Account → Personal data → Download my data. Signed-in GET /api/auth/privacy/export returns an attachment with schema version and timestamp, derived solely from the authenticated session. Account and team objects each produce an explicit allowlisted projection; a session recheck occurs before returning the combined file. No new stored telemetry or hosting service. The API is read-only, does not settle daily rounds, and uses private/no-store headers.

Included: account profile, passkey labels/timestamps (not credential material), saved lesson state, favorites, own playbooks, personal encounter totals, scored progress and bests, question exposure/recall summaries, achievement timestamps, prestige ranks, own answered current-round data, last result summary, indexed duel participation/results (no other participant's identity or answers), daily score rows and authored reports.

Limits: this is a useful personal-record export, not a claim to complete statutory access. Shared daily and report scans are bounded to 500 keys per category and flagged at the limit. Duels follow the existing bounded personal index. Device-only data, expired/pruned records, provider logs/backups, invitation records, other users' data, account credentials, secret hashes, internal receipts and unasked questions/answer keys are excluded. Source inventory and pending feature stack must be reconciled before final policy publication; no assertion of legal compliance. A verified private request channel and fuller historical retrieval remain needed.

## Remaining RTPRIV-08B

Do not mark RTPRIV-08 complete. The existing account deletion path is unchanged. Design a durable deletion job/tombstone before revoking the account, confirm team cleanup before recording completion, support idempotent retries after failures without restoring credentials, reconcile in-flight writes and restore scenarios, and define retention of shared history and identifiers. Verify all storage namespaces against the current feature stack. Test failures at every cross-object boundary and current-device cleanup; remote disconnected copies cannot be guaranteed erased. Keep operator-only repair instructions and sensitive diagnostics private. No production deletion migration is part of this PR.

## Review and verification

Claude: run npm test, browser and bundle checks; review privacy-export.js projections and request isolation, verify attachment on mobile, check session revocation and concurrent deletion, check bounded scans and actual data shapes, and test with realistic stored records. Consider per-account abuse controls if repeated export requests threaten the free-tier budget. No local test run was executed by the PR author.
