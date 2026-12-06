# RootTrainer — Application security assessment and remediation plan

**Date:** 2026-12-05  
**Assessment baseline:** b548210ff3ed04a78965d5fd67b8b422716558cc  
**Status:** Draft for independent security review; not a certification or authorization to deploy.

## Executive summary

RootTrainer has an invite-only identity system, one immutable account-ID grant for Organizer and Developer, team-scoped gameplay state, secure cookies, server-side scoring and predeployment tests. The source-assisted assessment found no confirmed critical issue or direct ordinary-player role-assignment bypass. It identified two high-, six medium- and three low-priority hardening findings. Four controlled checks reproduced defects in isolated source logic. This is not a completed production penetration test. Severity is provisional and reflects the voluntary educational app's threat model, not a formal CVSS score.

The repository is public. This report intentionally describes security objectives, remediation and acceptance criteria rather than publishing exploit sequences, malformed payloads, or detailed reproduction traces before remediation. The owner has the separate assessment in their private conversation. Reviewers should perform reproduction and share sensitive results through a private channel, using synthetic accounts and isolated storage.

The user has explicitly deferred mandatory Microsoft Authenticator MFA (PR #56). Do not implement or enable it in this initiative. Keep everyday passkey login and invite onboarding simple; additional verification is proposed only for high-impact security actions.

## Scope and evidence

Reviewed Worker and Durable Object routing, account lifecycle, registration/invites, sessions, passkey verification, team registry and learning permissions, gameplay and scoring, browser state/rendering, protected learning assets, static security headers, offline service worker, deployment scripts and Actions configuration. Existing production deployment run [47575046326](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47575046326) succeeded, including unit tests, bundle check, browser tests, deployment and HTTP health check.

Four bounded checks used the retrieved implementation in isolated deterministic fixtures: session consistency, device-link revocation, malformed data parsing and membership consistency. The fixture cryptography and storage were simulated where required; Cloudflare concurrency semantics were not independently established. Source-only findings are not demonstrated live exploits. No production requests designed to exploit or exhaust the app, no real-account changes, no secret inspection, no dependency advisory scan and no independent TLS/edge configuration validation. Existing CI success is evidence of existing coverage, not a guarantee against these findings.

## Threat model and invariants

External unauthenticated visitors, malicious or curious ordinary players, stolen session or recovery credentials, stale/shared browser sessions, concurrent requests and compromised build dependencies. Protect sole administrative authority, player privacy, invite integrity, availability within free-tier limits and fair game records. Never use display names as authorization. No external identity provider, employer credentials, paid infrastructure, second organizer or silent promotion. Preserve team membership, account IDs, existing passkeys and recovery options. No merge/deploy until owner approval. Never publish credential values or sensitive test reproductions in this public repository.

## Finding register

| ID | Area | Priority | Assessment basis |
|---|---|---|---|
| RTSEC-01 | Session lifecycle consistency and revocation | High | Controlled fixture reproduction; runtime confirmation outstanding |
| RTSEC-02 | Fresh authentication for security-sensitive actions | High | Source review; threat-model dependent |
| RTSEC-03 | Revocation of outstanding device authorizations | Medium | Controlled fixture reproduction |
| RTSEC-04 | Bounded WebAuthn decoding and validation | Medium | Bounded parser check; impact not load tested |
| RTSEC-05 | Atomic invitation/account/team membership writes | Medium | Controlled fixture reproduction; runtime confirmation outstanding |
| RTSEC-06 | Browser identity-scoped state | Medium | Source review; browser confirmation outstanding |
| RTSEC-07 | Availability and abuse budgets | Medium | Source review; quota/load assessment outstanding |
| RTSEC-08 | Administrative accountability | Medium | Source review; edge/organization logs not inspected |
| RTSEC-09 | Daily challenge integrity | Low | Source review; distinguish cheating from authorization risks |
| RTSEC-10 | Reproducible and reviewed dependencies | Low | Source review; CVE status unknown |
| RTSEC-11 | Data retention and deletion completeness | Low | Source review; retention policy validation outstanding |

## Proposed resolutions and acceptance criteria

### RTSEC-01 / P1 — Session integrity
Make issuance, account session index updates, renewal and revocation consistent and atomic. Validate authoritative account existence and active membership/team state when authorizing sessions. Use a monotonic revocation generation or equivalent server-side mechanism; individual logout should remain individual, global logout invalidates all, and recovery rotation preserves only the explicitly intended session. Ensure stale snapshots cannot recreate revoked state. Analyze legacy sessions and fail closed without unnecessarily signing out legitimate users; document migration and rollback. Keep the sole Developer grant unchanged.

Acceptance: concurrent sign-ins retain correct session tracking and cap; global logout, deletion and admin removal invalidate all affected tokens; renewal cannot resurrect revoked sessions; valid sessions and normal login continue; actual workerd concurrency tests supplement memory fixtures.

### RTSEC-02 / P1 — Credential protection
Propose fresh user-verified passkey authentication (or carefully designed existing recovery proof) for registering/removing credentials, rotating recovery credentials and high-impact account/admin changes. Bind proof to account, session, purpose and short expiry, validate server-side and consume atomically where appropriate. Preserve first enrollment, passkey-less recovery and owner break-glass access; avoid a circular dependency on a lost credential. Explicitly review what is feasible without making normal sign-in harder. This is step-up reauthentication, not mandatory TOTP or a claim of formal MFA assurance.

Acceptance: sensitive changes require valid fresh proof under the selected policy; wrong-account, expired, replayed and revoked proof rejected; initial enrollment, legitimate recovery and sole-admin recovery demonstrated; ordinary gameplay/sign-in unaffected.

### RTSEC-03 / P1 — Device authorization lifecycle
Invalidate pending device authorization on global sign-out, recovery rotation, account deletion/removal and security revocation. Bind authorization to the active account and revocation generation, enforce expiration and one-time use atomically, and ensure concurrent claims cannot bypass revocation. Review whether admin grant transfers should additionally invalidate existing link authorizations.

Acceptance: valid fresh link works once; all security-revoked links fail; simultaneous claims/revocations have a defined safe outcome; normal device linking remains convenient.

### RTSEC-04 / P1 — WebAuthn robustness
Audit custom CBOR, authenticator data, DER signature and base64url decoding against the WebAuthn specification. Enforce bounded lengths, collection sizes, depth, input consumption, supported key parameters, credential ID consistency and safe failures; review user presence/verification policy and challenge lifecycle. Prefer standards-conformant minimal implementation or a vetted dependency only if justified by security, cost and bundle impact. Use bounded fuzz/property tests in an isolated environment. Never test exhaustion against production.

Acceptance: well-formed existing ES256/RS256 credentials continue working; invalid/truncated inputs are safely rejected with bounded CPU and memory; wrong origin/RP/challenge, replay, unsupported key and invalid signature rejected; mobile and desktop passkey compatibility retained. Review actual browser and Worker behavior, not only mocks.

### RTSEC-05 / P1 — Registration consistency
Make invitation redemption, account initialization, roster membership, seat and team-size enforcement a consistent transaction. Ensure recovery/session issuance cannot strand a partially created account. Define idempotency, rollback and repair for existing inconsistencies; repair must be dry-run first and owner approved. No data deletion or automatic team moves.

Acceptance: simultaneous room invite joins respect limits; each successful account appears exactly once in the correct team; failed operations do not consume seats or leave unreachable accounts; personal invitation is single-use; disabled team blocks new registrations; first member has no elevated rights. Validate against actual local Durable Object storage.

### RTSEC-06 / P2 — Browser isolation
Reset user-specific transient state on logout, identity changes, session invalidation and recovery. Scope async requests to current account and route; discard obsolete results; avoid caching secrets or personalized content in the service worker. Review restored tabs and same-device account switching.

Acceptance: account B cannot see account A's stale round, review, achievements, team labels or privileged UI after account switch; API remains authoritative. Normal same-account reload and resume preserved.

### RTSEC-07 / P2 — Availability
Measure free-tier Worker and Durable Object request, CPU and storage usage with synthetic users. Apply bounded per-account/network/operation budgets; optimize repetitive team leaderboard reads, cleanup and pagination. Avoid shared-office NAT lockouts and paid infrastructure. Test safe bounded workloads locally; production load tests require separate approval. Inspect edge rate limits and error handling without assuming paid WAF features.

Acceptance: bounded expensive requests and state growth; predictable quota behavior; clear retry responses; ordinary room joins and play remain functional; no added hosting cost.

### RTSEC-08 / P2 — Administrative accountability
Design a private bounded security-event history for grant changes, team policy/state changes, invitation issue/revoke, administrative removal and recovery actions. Record timestamp, actor ID or operator class, target ID, operation and result; no raw credentials, invite links, recovery values, session tokens or unnecessary personal data. Define retention, access controls and abuse budget; do not expose audit records to ordinary players.

Acceptance: only sole authorized administrator or private operator can access relevant logs; audit event is consistent with privileged mutation; no sensitive tokens in logs; explicit retention and deletion policy.

### RTSEC-09 / P3 — Fair-play integrity
Review daily question selection and whether unpredictability is appropriate. Persist the first server-generated daily selection atomically and preserve same-team consistency and existing in-progress games; avoid treating a public question bank as secret. Clarify that collusion and external answer lookup cannot be completely prevented. Review score settlement and repeated/concurrent gameplay operations.

Acceptance: one stable daily per team/day under concurrent starts, documented cross-team behavior, server-authoritative scoring and no duplicate settlement; no changes to question content.

### RTSEC-10 / P2 — Build supply chain
Commit a reviewed lockfile and use reproducible npm installation in CI/deploy where applicable. Check direct and transitive advisories, keep Actions pinned to verified revisions, review permissions, environment protection and least-privilege Cloudflare token scope. Confirm current runner/runtime compatibility. Do not print secrets or blindly apply audit fixes. Separate dependency changes from authentication changes.

Acceptance: repeatable installs and green test/build workflows; advisory report with actual scan results and actionable triage; no added runtime dependencies without justification. Existing pinned Actions preserved.

### RTSEC-11 / P2 — Privacy retention
Inventory account identifiers and display names in invitation histories, reports, game state, session/credential records and audit history. Define what is intentionally retained as anonymized aggregate/shared results and what must be removed. Use pagination and safe idempotent deletion/repair, including concurrent requests. Free-text reports need an explicit retention/minimization policy rather than assuming names are the only personal data.

Acceptance: deleted members cannot authenticate; private credentials and personal records are removed; retained shared records follow documented anonymization/retention; no cross-team or other-player deletion; test existing and newly created accounts.

## Proposed implementation sequence

| PR | Scope | Dependencies |
|---|---|---|
| RTSEC-PR01 | Session lifecycle and revocation | None; first |
| RTSEC-PR02 | Credential step-up and device authorization | PR01; owner approves recovery design |
| RTSEC-PR03 | WebAuthn parser hardening | Independent; prioritize alongside PR01 |
| RTSEC-PR04 | Atomic registration and membership | Coordinate with PR01 to avoid conflicting account writes |
| RTSEC-PR05 | Availability and rate budgets | Measure first; preserve free-tier and shared NAT usability |
| RTSEC-PR06 | Browser isolation and privacy/deletion | Coordinate with PR01/04; dry-run repair |
| RTSEC-PR07 | Administrative audit and supply chain | Separate commits/PRs if review scope grows |
| RTSEC-PR08 | Independent security regression suite | Add regression tests with every preceding fix; final cross-cutting review |

RTSEC-09 fair-play work may be a separate small PR after authentication hardening. P1–P3 are implementation urgency; severity in the register is impact-based. No code fixes are included in this document PR.

## Independent review instructions (Claude)

1. Review this report against the exact baseline, then compare current main and overlapping PRs. Do not duplicate landed work or assume the four fixture findings establish production exploitability.
2. For each finding provide Agree / Partially agree / Disagree / Needs validation; severity rationale, prerequisites, affected invariant, proposed fix, migration/rollback risk, and concrete test strategy. Distinguish reproduced fixture defect, source inference, real runtime reproduction and production verification.
3. Challenge the session revocation, enrollment, authorization and recovery model particularly closely. Preserve a single immutable admin grant; no public setup, self-activation, legacy owner privileges or additional organizer. Private operator bearer recovery remains a separate control plane. Review whether server-side permission checks cover every protected route and static asset normalization; check revoked/disabled accounts, stale authorization, cross-team requests, concurrent operations and malformed data. Look for missed findings and overstatements.
4. Assess whether proposed step-up reauthentication is proportional and compatible with simple passkey sign-in and existing recovery. MFA #56 is deferred. No lockouts or credential migration without an explicit tested recovery plan.
5. Review attack-surface coverage gaps: real workerd concurrency, input fuzzing, asset routing/normalization, frontend account switch and output escaping, CSRF, object authorization, dependency advisories, secret/CI permissions, production TLS/headers/edge configuration and free-tier budgets.
6. Recommend a prioritized small-PR plan with acceptance tests. Do not execute production attack traffic, use real credentials, alter production data, merge, deploy or activate MFA. Keep sensitive evidence and precise exploit details in a private review channel rather than public comments.
7. Return an overall release recommendation, explicit blockers and an independently prioritized remediation list. Do not equate green CI with a clean penetration test.

## Verification gates

Every implementation PR: run `npm test`, `npm run check:bundle` and `npm run test:browser` as appropriate, record actual execution/results, and add deterministic regression tests. Test real local Cloudflare runtime for concurrency-sensitive changes. Require independent review and green CI before any authentication release. Owner approves merge and manual production deployment; then verify health check, owner access, ordinary player denied privileged features, isolation, normal passkey login and tested recovery with authorized synthetic accounts. Do not deploy the report alone as a security fix.

## References for independent review

- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
- OWASP WSTG: https://owasp.org/www-project-web-security-testing-guide/
- WebAuthn specification: https://www.w3.org/TR/webauthn-3/
- Cloudflare Durable Objects documentation: https://developers.cloudflare.com/durable-objects/
- Existing test coverage and deployment history in the repository.

These are reference frameworks for the reviewer, not claims that RootTrainer has been certified against them.
