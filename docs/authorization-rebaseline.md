# RTPRIV-07 — Authorization and security rebaseline

Baseline: #106 branch f12f7f090d3c2d3a132375b5a6f334641ddcba44, including stacked #104/#105. Compare the draft assessment in [#57](https://github.com/bcassidy-syseng/roottrainer/pull/57); preserve its RTSEC IDs. Source review only; no production testing or exploit reproduction. Pending monster/relic/audio stack must be reassessed against its actual merge result.

| Finding | Current evidence and remaining gate |
|---|---|
| RTSEC-01 | Improved here: initial session and account creation share a transaction; session authorization checks current account, roster, indexed token, tombstone and active team; renewal and issuance transact against authoritative state. Revocation remains dependent on the #105 object-local serialization design; prove concurrency and rollback with real workerd, including in-flight cross-object authorization and old account compatibility. |
| RTSEC-02 | Open: credential step-up is a distinct product/security decision, not mandatory MFA. Registration challenges now bound to initiating session; global sign-out and recovery rotation clear pending enrollment. Review fresh-proof design without blocking first enrollment or recovery. |
| RTSEC-03 | Existing global logout/rotation clear device links; #105 deletion clears links and denies tombstoned accounts. Issuance now rechecks current link/recovery/credential binding. Test concurrent redemption and revocation. |
| RTSEC-04 | Existing CBOR truncation/depth guards, origin/RP checks and bounded request body. Full WebAuthn parser conformance, canonical encoding and property tests still open; do not claim complete validation. |
| RTSEC-05 | Existing invitation/roster transaction now includes initial session. Strict account membership/credential checks may reject inconsistent legacy rows; no automatic recreation or data migration. Lost successful join response recovery remains an operational concern. |
| RTSEC-06 | Existing browser view revisions and account binding, static-only offline service-worker cache; #105 adds device cleanup. Real same-device switch, stale async response and restored-tab regression review remains open. |
| RTSEC-07 | Existing bounded invite/passkey attempts, #104 export caps, #105 pagination and #106 maintenance throttle. Actual free-tier CPU, storage and concurrency measurements and export-specific abuse budget remain open. |
| RTSEC-08 | Sole developer grant remains operator-controlled; revoke now validates target team, grant requires current membership and rejects deleted accounts. Private audit history remains open; retention/access design must precede storing new records. |
| RTSEC-09 | Existing server-authoritative game state, receipts and daily settlement; concurrent fair-play and duplicate-settlement regression review remains open. |
| RTSEC-10 | Review lockfile/CI reproducibility, Actions pinning, advisories and least privilege separately; no actual dependency advisory scan in this PR. |
| RTSEC-11 | #104–106 address bounded export, deletion and maintenance/recovery; shared history remains linkable, independent ledger and legal retention approval outstanding. |

## Authorization boundaries

Public: static shell, legal overview, health, invitation/recovery/passkey/link authentication ceremonies subject to existing server controls. Protected learning asset routes require authenticated session and team feature. Personal APIs derive account and team from cookie; no client-selected identity for data export. Team policies and invitations require the sole Developer grant; operator endpoints require private bearer key. Recovery reconciliation additionally requires recovery hold. Internal Durable Object paths are not public endpoints. Current team permissions can change between account and team object calls: validate the residual race explicitly in a real-runtime fixture, do not infer distributed atomicity from an object-local transaction.

## Review gates

Run npm test, npm run check:bundle and npm run test:browser. Added isolated regressions for authoritative session/roster validation, stale issuance and credential rotation, session caps and team-scoped developer revocation. Existing passkey, invitation, privacy and security tests must remain green. Verify real concurrent account creation, logout/renewal, passkey enrollment and credential removal, device-link claim, deletion and maintenance; check that legacy valid accounts are not unnecessarily signed out. An inconsistent orphan record is intentionally denied; review privately before any repair. Source findings are not a production penetration test. Do not publish sensitive test traces or production identifiers. No mandatory MFA, new tracking or paid infrastructure. No local tests executed; do not merge/deploy before owner and independent reviewer signoff.
