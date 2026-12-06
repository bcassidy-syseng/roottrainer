# RootTrainer — privacy data inventory and evidence register

**Phase:** RTPRIV-01 (the privacy audit proposed in the legal/privacy/security roadmap). **Date:** 2026-12-06. **Baseline:** [46f5d0e](https://github.com/bcassidy-syseng/roottrainer/tree/46f5d0e3d9baaefdd6ebb36d89aa6d0200b463a1). **Status:** source-backed working inventory; not a published privacy notice, certification, or legal opinion.

The previous security assessment in [PR #57](https://github.com/bcassidy-syseng/roottrainer/pull/57) already uses RTSEC-01 through RTSEC-11 for different security tasks. Preserve its identifiers. Use RTPRIV for this legal/privacy program, cross-reference its security work rather than recreating it. Normal login remains simple; mandatory authenticator MFA remains deferred. Hosting stays on the free plan.

## Scope and system boundary

RootTrainer is an invite-based, voluntary learning service. The browser communicates with same-origin Cloudflare Workers and SQLite Durable Objects. The Worker derives identity and team from a cookie-authenticated session, not from a user-supplied team identifier for ordinary learning. Account records live in the account object; game and recall records in team objects; selected preferences and downloaded learning materials on the device. Public static code and assets are separate from protected learning content. No employer account integration, payment collection, advertising SDK or runtime third-party AI service found in reviewed main source. Source links can take the user to external websites. Clipboard actions write text locally and do not execute commands.

Evidence: [wrangler.jsonc](../wrangler.jsonc), [src/worker.js](../src/worker.js), [src/accounts.js](../src/accounts.js), [public/_headers](../public/_headers), [package.json](../package.json), [README.md](../README.md). The configured Worker observability flag is false, not evidence that edge access, provider security or infrastructure logs are absent. Existing Hub announcement and DM hooks default to no-op and the standalone Worker does not supply external senders; legacy comments are not evidence of active Discord transfers. Verify actual environment configuration before making public claims.

### Server-side inventory — current main

"Expiry" means logical validity, not necessarily physical erasure. Count caps are not time limits. "Account lifetime" below means no general time-based deletion observed in the reviewed path, not a recommended final retention period.

| Data category | Purpose / collection | Access and storage | Observed lifecycle / unresolved question | Evidence |
| --- | --- | --- | --- | --- |
| Account ID, display name, team, creation and membership | Invitation registration and identification | Account object; own account, team membership views as allowed, developer directory | Account lifetime; removal revokes account and removes membership; history and recovery copies require separate treatment | accounts.js join, members, forget |
| Session credentials and device index | Authenticate and resume | Secure HttpOnly SameSite Strict host-only cookie; server stores token hashes, associated identity, expiry | 30-day sliding session, renewal after half life, max 10 sessions; revocation and lazy sweep; verify physical expiry | accounts.js TTL, sessionCookie, session, sweep |
| Recovery credentials and device-link authorizations | Restore access | Recovery/link hashes, one-time secret displayed or supplied by player; internal account storage | Recovery until rotated/deleted; link 5 minutes, one use; sweep and revocation; review account and credential lifecycle against #57 | accounts.js link, recover, revokeAll, forget |
| Passkey registration and assertion | Passwordless sign-in | Credential ID, public key, counters, labels, timestamps; device/authenticator performs verification; application does not store fingerprint or face templates | Up to 10 passkeys; until removed/account deleted; challenge 5 minutes | accounts.js, webauthn.js |
| Invitation issue and redemption records | Controlled membership | Hashed invite, issuer, team, timestamps, use counts, join identity history; developer/operator | Personal invite 7 days; room up to 240 minutes and 100 uses; retained index capped at 100 and pruned around 30 days after expiry when issuing; verify old unvisited records and issuer references | accounts.js invite issuance and forget |
| IP-derived abuse controls | Prevent guessing and excessive registration | CF-Connecting-IP passed to account logic, hashed rate-limit identifiers; provider may process raw IP | Failure window 10 min, join window 1 hour; other endpoint budgets vary; lazy cleanup, no guarantee of deletion at window boundary | worker.js, accounts.js bump/sweep |
| Quiz rounds, answer history, recall and review | Learning and resume | Team object, personal views; question IDs, selections, timing, first-answer results, confidence, review receipt, per-question recall stage | Seen cap 300, missed cap 200; recall sharded; current round and latest receipt; no general elapsed-time policy established | hub.js, retention.js |
| Progress, achievements, Prestige, daily challenge scores, records | Personal learning and optional competition | Team object; mode-dependent projections; own detailed progress; authorized peers may see comparative summaries in friendly/competitive modes | No universal age-out observed; deletion removes private profile and replaces displayed former-player names in some retained histories | hub.js, competition.js, forget |
| Duels, opponent identities, status, results, preferences | Optional peer challenges | Team object; participants and authorized views; account IDs used for routing | 24-hour challenge validity does not imply erasure; per-player index capped, full history retention requires verification | duels.js, hub.js forget |
| Lesson checks and completion | Learning continuity | Account object, own account; offline sync writes verified progress | Account lifetime; deletion removes lesson progress | lesson-progress.js, accounts.js |
| Reference favorites | Personal reference tools | Account object, own account | Account lifetime; deletion removes favorites | accounts.js referenceFavorites, forget |
| Playbooks | Create private or team-shared technical procedures | Account object; own or same-team shared access; authored title, description, author label, commands, notes, revisions and steps | User deletion and account removal paths; caps 20 own, 100 shared/team, 12 steps; verify copies and exports; prohibit confidential data | playbooks.js |
| Question reports | Correct errors and outdated material | Team object; reporter ID/name, reason, up to 300 characters of free text, timestamp; private moderation/operator | Moderation can clear reports; queue cap 500 question IDs is not a universal report TTL; free text needs separate retention/redaction | hub.js report/moderate/forget |
| Team policies and administrative metadata | Access and product settings | Account object, developer role; team identifiers, configuration, membership and grant | No general expiry; disabling a team is not deleting its data | accounts.js, competition.js |
| Weekly Encounters | Opt-in cooperative activity | Account object; team health, encounter week, aggregate eligible credit, personal dedup keys and damage | Current week + 12 concluded encounters; personal member state rolls on use and is removed on account deletion; small-team aggregate inference remains possible | encounters.js, accounts.js |

**Important distinction:** former-player labels are not proof of irreversible anonymization. Stable identifiers, timestamps, results, opponent records and free text may permit linkage. Treat retained history as potentially personal until the deletion/re-identification review establishes otherwise. Do not describe hashed IP data as anonymous. Do not promise deletion of all copies at the instant an account is removed.

### Device storage

| Storage | Purpose and content | Current lifetime / control |
| --- | --- | --- |
| Authentication cookie | Opaque session token | Sliding 30 days, expires on logout; cookie clearing alone is not server-side revocation |
| Local haptic setting | Device-level on/off preference | Until changed or site storage cleared |
| Reference copy preferences | Per-account command-ID counts; personalized ordering, not remote analytics | Browser local storage; no fixed TTL observed; account/device-specific clearing needs review |
| Topic view preference | List/grid selection | Session storage |
| Round resume pointer | Account-scoped reference to a round | Session storage; cleared on relevant transitions; not a credential |
| Temporary UI message | Sign-out/reload feedback | Session storage; consumed on load |
| Offline identity marker | Account/team binding and permission marker | Local storage; invalidation rotates binding/epoch; not usable as login |
| Offline learning pack | Opt-in protected content, grant/binding, pending lesson checks | Session storage; 24-hour content lease, up to 7-day sync deadline; bounded pack; invalidation on account/permission changes; may persist in disconnected/restored tabs until invalidated/expired |
| Offline shell | Static offline HTML and scripts | Service-worker Cache Storage; versioned replacement; no authenticated API-response cache intended |

Evidence: public/app.js, public/reference.mjs, public/offline-store.js, src/offline-learning.js, public/sw.js, public/_headers. Distinguish the local personalization count from session replay or remote analytics. Do not add a generic consent banner that purports to disable authentication or required storage. Determine applicable notice/consent requirements for optional storage separately, including access from relevant jurisdictions.

### Pending feature delta — do not represent as deployed

Compared [PR #96 head 96af01e](https://github.com/bcassidy-syseng/roottrainer/tree/96af01e1ab4e91757f26bf4586c62c5bd39376d2) and the sound implementation [PR #101 head 1954533](https://github.com/bcassidy-syseng/roottrainer/tree/1954533f0455b9801276d985f3fcf4f017d17a91). Reconcile merge order and actual deployed version before publication.

- Intrusions: account-scoped opt-out, Eastern-day count, last appearance and recent line IDs (24); context used to choose dialogue, not session replay. Personal state deleted on account removal path.
- Relics: team loot and trophy totals; personal ownership, charges, equipment, bounded consumption receipts (128), streak protection and question effects; personal records split across account and team objects, pledge references removed on deletion. Accuracy and rankings remain distinct from enchanted scores by design; verify tests.
- Monster Portal: developer team roster, damage, health, taunt policy and current encounter summary. No new tracking service. Confirm role access and privacy-aware aggregate settings.
- Audio: device-local sound preference, default off, original local synth; no microphone/audio upload, third-party playback request or recording in reviewed audio implementation. Same-origin offline shell update.
- Pending topic-assignment PR #90: separate delta review before release; do not assume its new policy fields have been inventoried here.

### External parties and infrastructure

Cloudflare is the hosting/storage/edge provider. GitHub provides source hosting and CI; deployment uses environment secrets and synthetic test credentials. Review GitHub workflow artifacts/logs for production data leakage and retention; no routine production player export to GitHub was established. A user's browser/OS/passkey provider may sync passkeys independently; RootTrainer stores public credential material. Clicking documentation sources can expose ordinary navigation information to the destination; RootTrainer has a no-referrer policy in the reviewed static headers. Actual provider contracts, geographic processing, logs, retention settings and production deployment configuration are owner-side checks.

SQLite Durable Objects support point-in-time recovery for the preceding 30 days per Cloudflare documentation. Verify applicable account configuration and recovery lifecycle. Design restoration so deleted users are not silently recreated; do not claim immediate backup erasure.

## Evidence and policy release blockers

1. Identify the actual service operator/legal entity, contact channel, intended age and geographic availability. Confirm whether use is strictly voluntary and whether employers have any role; do not imply an employer partnership or certification.
2. Validate the complete inventory against the deployed build and Cloudflare dashboard, provider terms/DPA, logs, backups and incident contacts. Review pending feature deltas.
3. Define category-specific retention and verified deletion/export behavior. Existing deletion checks are meaningful but do not establish complete erasure across every store, historical result, device or backup. Require idempotent completion across account/team stores and fault-injection tests. Keep sensitive technical reproduction details out of the public repo.
4. Prevent submission of credentials, customer information, proprietary runbooks and personal data about others in Playbooks and report notes. Add short contextual notice and private moderation/reporting process. No external scanning service required.
5. No new trackers, session replay or remote analytics without a fresh inventory, lawful-basis/consent assessment as applicable, and independently reviewed implementation. Avoid collecting extra personal information simply to obtain acceptance.
6. No public privacy promise of anonymity, absolute security, no provider logging, fixed geographic residency or complete immediate deletion until verified. Public policy should describe the actual current behavior, including shared-history exceptions and how to request deletion.
7. Maintain the legal and privacy pages without requiring sign-in; agree Terms separately from optional processing. Review with qualified counsel before reliance.

## References for policy drafting

- [FTC, Protecting Personal Information: A Guide for Business](https://www.ftc.gov/business-guidance/resources/protecting-personal-information-guide-business) — inventory, minimization, retention and access controls.
- [Cloudflare Customer DPA](https://www.cloudflare.com/cloudflare-customer-dpa/) — review actual applicability to the operator's service agreement.
- [Cloudflare Durable Objects storage](https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/) — SQLite storage and recovery capability.
- [Pennsylvania Breach of Personal Information Notification Act, as amended](https://www.legis.state.pa.us/WU01/LI/LI/US/HTM/2005/0/0094..HTM) — incident-response review; applicability and notice duties require assessment of the actual incident, operator and affected people.

These references inform engineering requirements, not a conclusion that every cited law applies. No production data accessed, no attack traffic sent, no live dashboard inspected, no tests executed for this documentation-only change.
