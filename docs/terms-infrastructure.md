# RTPRIV-05A — versioned Terms infrastructure (inactive)

This is engineering preparation, **not** an approved legal policy, effective date or activation. `src/terms.js` has an empty registry and no active version. No existing user is required to accept anything when the registry is inactive; no synthetic or draft Terms are published. Activation is a separate RTPRIV-05B change after actual owner/counsel approval.

## Contract

- A reviewed immutable Terms document has a unique version, effective date, exact UTF-8 text and SHA-256 digest. The server returns only the configured version, never a client-supplied policy.
- Public GET /api/legal/terms returns the active metadata or null. GET /api/legal/terms/document?version=... serves an exact registered text document without authentication.
- A new invited account with active Terms must explicitly submit agreement to the exact version and digest before invite redemption/account creation. No preselected checkbox. The initial join attempt discovers the requirement and displays it before the user can confirm.
- Existing accounts without a matching receipt may authenticate and recover, but ordinary authenticated learning and administration APIs return 428 until acceptance. The protected learning assets also enforce this requirement. The acceptance view retains sign-out, recovery-code rotation, export and deletion; the server additionally preserves other explicit credential management paths. Operator bearer routes remain subject to their separate incident and administrative controls.
- The account receipt contains only version, digest and server acceptance timestamp; repeat acceptance of the same version preserves the original timestamp. It is included in personal export and removed with the account. This design retains the latest receipt, not an unlimited agreement history. Counsel must decide if additional historical evidence is necessary before activation.
- A new version/digest requires a fresh explicit agreement. The policy notice and optional storage/consent controls are separate; this is not blanket consent to data processing.
- Offline packs cannot be downloaded or synced when the server returns 428. A previously authorized disconnected pack cannot be remotely withdrawn; its existing lease and sync expiry remain. Pending checks are preserved on a 428 response, rather than discarded solely because Terms changed. User-initiated sign-out and account deletion still invalidate local offline access.
- Existing in-flight actions and cached content cannot be retroactively revoked. Reconcile the actual merged application and protected routes before activation.

## Activation checklist (05B, not this PR)

1. Resolve operator identity, applicable jurisdiction, eligibility, contact, scope and all relevant owner decisions in `docs/legal-decision-register.md`.
2. Obtain approved final Terms, Privacy Policy and storage notice. Establish actual effective dates and accessible publication; do not reuse a version identifier for changed wording. Preserve prior approved document text for reference.
3. Populate registry only with approved documents; compute digest over exact UTF-8 bytes. Verify rendering/readability and public URLs, then select approved active version. Strict release check requires the active Terms version to equal the approval record policyVersion and verifies each registered text digest. Do not use an environment toggle to bypass review.
4. Exercise join, existing account, new version, multiple tabs, recovery/passkeys/device links, stale versions, retries, decline, export/deletion, administrative bootstrap, incident holds, offline sync and expiration on an isolated real Worker and mobile/browser fixtures. Review accessibility and legal adequacy of the presentation and affirmative action; verify no existing-account lockout from rights tools.
5. Review receipt retention and evidence with counsel, update actual data inventory and final privacy wording, and follow the exact-revision production gates. No approval status is advanced by this PR.

## Verification

Added synthetic unit/Worker compatibility tests. The active registry is exercised in account-level fixtures; full activated Worker/browser testing remains an activation requirement. Repository tests were not executed locally by the author. No production activation, merge or deploy.
