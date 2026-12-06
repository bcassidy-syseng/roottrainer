# RootTrainer — owner decision and release evidence register

Status: proposed decisions, none newly approved. Baseline #113 (7837b251416d97a79acd8c4f8061f6e2230d6887). Review date 2026-12-06. Companion to [release gates](release-gates.md), not a final legal policy or legal opinion. This public document contains no private contacts, contracts, legal advice, credentials or member records. Keep actual evidence and sensitive answers privately. Record opaque evidence references in the approved release record only after verification.

## 1. Owner decisions — answer in order

The recommendations below are a coherent starting package, not approval by silence. Existing product principles (free hosting, voluntary learning, simple login, no ads/tracking) remain in force. A change to those principles requires a separate review.

| ID | Decision required | Recommended default / boundary | Acceptance evidence / gate |
|---|---|---|---|
| LD-01 | Who legally operates RootTrainer? Individual or existing entity; operator location; any employer involvement or IP obligations. | Identify the actual operator. Do not invent an entity, use employer branding or imply employer sponsorship. Counsel assesses form, liability, applicable law and whether a public address is required; use a lawful business contact where appropriate rather than publishing a home address by default. | Verified operator identity and counsel review; policies/providers |
| LD-02 | Who may join, and where is the service intended to operate? | Invited adults 18+, initially US-based; voluntary professional learning only. No school, child-directed or employer-managed deployment. No collection of date of birth, employer identity or geolocation just to enforce scope. Invitation and eligibility practices are not age verification or geofencing. Evaluate actual audience and international access separately. | Owner-approved scope, eligibility and underage-response procedure; policies/providers |
| LD-03 | What contact channels will be monitored? | One monitored private service mailbox for privacy, accessibility, content rights and ordinary support; GitHub private vulnerability reporting for security with a verified non-GitHub alternative. Owner and alternate named privately. Do not publish unverified addresses or depend on public issues. Choose a secure way to contact invited users during an incident without collecting unnecessary contact data. | Test delivery from outside owner account; contact/triage/access records; policies/incident/disclosure/accessibility |
| LD-04 | What workplace use and peer visibility are allowed? | No hiring, ranking for employment decisions, compulsory participation or individual performance surveillance. Collaborative default for new teams, friendly/competitive optional where team settings permit and participation is voluntary. Review existing default and behavior before promising this; no unapproved changes to established teams. Personal learning detail remains private; explain shared records and small-team inference. | Owner-approved acceptable-use and actual team policy behavior; inventory/policies/authorization |
| LD-05 | What personal data do we retain, and for how long? | Adopt category schedule below only after review. Retain useful personal learning progress while account is active; no silent inactivity purge. No new analytics or indefinite report-text retention. Treat linkable shared records as personal data. | Approved schedule, implemented maintenance and tests, verified restore procedure; data-rights/policies |
| LD-06 | What content rights and moderation terms apply? | User retains rights they hold; narrowly scoped permission to host/process/display to selected recipients and moderate content for providing service. No broad AI-training/resale license. No confidential employer/customer data, copied exam banks or unlicensed media. Owner chooses a repository license only after actual rights clearance; public repo does not automatically mean open source. | Counsel-approved terms, rights review and private complaint route; rights/policies |
| LD-07 | What contractual protections and change mechanism are appropriate? | Plain-English limitations subject to non-waivable rights; no invented damages cap, mandatory arbitration or jurisdiction clause. Present final Terms once at join; one concise prompt for existing users on material changes. Privacy/device notice is not blanket consent. Rights tools, legal pages, sign-out and recovery remain reachable if acceptance is outstanding. | Actual approved versioned documents, tested server receipt and counsel review; policies/terms |
| LD-08 | What service and budget commitments are approved? | Free access, Workers Free, no advertising or paid infrastructure, no uptime guarantee. Domain renewal and any separately approved legal/business costs are distinct from runtime hosting. Suspend nonessential load rather than automatically upgrade. Decide emergency owner/alternate and policy for capacity exhaustion/service discontinuation. | Provider dashboard evidence and actual headroom; budget/providers/review |

## 2. Proposed category retention schedule (LD-05)

| Record | Recommended decision | Implementation or evidence still required |
|---|---|---|
| Sessions, device links, passkey challenges, rate limits | Existing 30-day sliding session, 5-minute links/challenges, endpoint-specific counter windows | Bounded physical cleanup and index consistency, workerd verification |
| Expired invitations | Existing approximately 30 days after expiry | Confirm business need and validate sweeps; revoke compromised issuer invites |
| Account/profile, learning progress, recall, achievements, Prestige, favorites, personal Playbooks | Account lifetime until user deletion; keep inactive accounts for now; revisit inactivity policy at annual owner review | Owner must approve any inactivity purge and advance notice; no new automatic purge authorized |
| Reports | Proposed 90 days after resolution, subject to legal preservation | Add resolution timestamp, safe bounded cleanup, private triage and tests before promising this |
| Detailed daily/duel history | Proposed 12 months | Decide treatment of aggregates and records; validate continuity/export/deletion; no current automatic age-out |
| Shared history after deletion | Keep necessary shared results only, minimize identifiers and free text; do not claim anonymity | Decide whether stable former-player ID is still needed, assess re-identification and historical index migration |
| Offline content/queued checks | Existing 24-hour content lease and up-to-7-day sync window | Current-device discard, identity change and disconnected-device limitations |
| Encounters, relics, monsters | Reconcile actual merged data and existing rolling/capped history before specifying a period | Update inventory and removal/export tests; no speculative TTL |
| Tombstones and independent recovery ledger | Keep minimum information necessary to prevent resurrection during recovery; no automatic expiry until reconciliation and lawful retention approved | Secure independent ledger, access, duration and disposal policy; actual restore drill |
| Provider logs/recovery copies, incident and rights cases | No invented retention period; confirm actual provider/account settings and counsel-approved purpose-specific retention | Review actual contracts/settings and preservation exceptions; limited access and documented disposal |

Retention recommendations are not published commitments. Distinguish logical expiry, deletion jobs, disconnected copies, provider backups and verified physical removal. Do not purge production data merely because this register exists.

## 3. Execution register — not owner decisions alone

Each item requires a real result; do not mark any mandatory gate approved just because code exists or CI is green.

| ID | Work / deliverable | Primary accountable role | Dependencies | Gate |
|---|---|---|---|---|
| LE-01 | Reconcile #102–113 and actual merged monster/relic/audio features against main; update key/route/browser/provider inventory and draft notices. | Engineering + independent reviewer | Actual merge result | inventory |
| LE-02 | Verify private service contact and alternate; test GitHub private vulnerability delivery, configure security contact expiry and test signed-out route under both holds. | Owner | LD-03 | disclosure, incident |
| LE-03 | Confirm Cloudflare/GitHub actual agreements, DPA applicability, settings, logs, transfers, account access and Free plan headroom. Verify dashboard variables survive isolated redeploy. | Owner + engineering + counsel | LD-01/02/08 | providers, budget |
| LE-04 | Review all ITIL records first, then other banks, lessons, Playbooks, branding, QR, dependency distribution and actual merged media; record provenance and permission or replace questionable content. | Owner + content reviewer + counsel | LD-06 | rights |
| LE-05 | Reconcile #57 and #107 findings; execute real runtime account/session/role isolation, stale writes, credential enrollment/revocation, export, deletion, maintenance failure and concurrency tests. | Engineering + independent reviewer | LE-01 | authorization, data-rights |
| LE-06 | Implement approved history retention and minimize linkable shared records where needed; demonstrate independent deletion ledger and isolated restore with security changes replayed; measure free-tier usage. | Engineering + owner | LD-05, LE-03/05 | data-rights, budget |
| LE-07 | Complete actual incident tabletop, compromised-factor replacement procedure, issued-invitation revocation, owner/alternate access and private notification route. | Owner + engineering + counsel | LD-03/08, LE-02/05/06 | incident |
| LE-08 | Manual keyboard, screen reader, zoom, contrast, motion/audio/animation and mobile review; remediate barriers on actual merged candidate. | Engineering + independent reviewer | LE-01 | accessibility |
| LE-09 | Finalize accessible Privacy Policy, Terms, device-storage and acceptable-use text using approved facts; counsel determines applicable rights, legal bases, notices, storage consent requirements, terms and effective dates. Review separately from the product overview. | Owner + counsel + engineering | LD-01–08, LE-01/02/03/04/06 | policies |
| LE-10 | RTPRIV-05: implement exact versioned Terms receipts after final wording approval; test join, current users, material changes, no duplicate prompt, decline/recovery/export/deletion, offline limitations. | Engineering + independent reviewer | LE-09 | terms |
| LE-11 | Review actual release candidate, run all tests and strict provenance, validate current contact/holds, digest and protected production environment approval. Confirm #113 activation will intentionally prevent normal deployments until all gates pass. | Owner + independent reviewer | LE-01–10 | review, all gates |

Do not treat LE-09 as publication authorization; policy pages and versioned acceptance must be coordinated in the reviewed release candidate. Signed-out previews can be tested with synthetic fixtures, then publicly deployed only with actual approval. Existing user access must not be disrupted by unapproved drafts.

## 4. Private owner worksheet

Keep answers and evidence outside the public repository. Use LD IDs, decision (approved / revised / deferred), exact choice, decision owner, UTC date, rationale, private evidence reference, next review date and dependent work. Use LE IDs with not started / in progress / verified / blocked, actual executed commands or evidence, reviewer, revision and unresolved risks. Decisions requiring counsel are not final solely because the owner selected a preference. Review provider terms again if circumstances change.

Suggested sequence: LD-01–04 first, then LD-05–08. Start technical verification in parallel without real user data, production changes or fabricated approvals. When enough facts are established, update existing drafts rather than generating competing policies. Only then implement RTPRIV-05 and complete the exact-revision gate. No status in docs/release-approval.json is changed by this register.

## 5. Source map and review snapshot

- #102 inventory/roadmap; #103 draft notices and safe use; #104–106 export/deletion/retention; #107 authorization; #108 provenance; #109 incident; #110 disclosure; #111 accessibility; #112 providers; #113 release gate.
- GitHub status checked 2026-12-06: #102–111 reported merged, #112 and #113 open. #105–111 merged into stacked predecessor branches, not necessarily main; verify ancestry and actual deployment rather than infer release from PR status.
- [Policy drafts](legal-policy-drafts.md), [inventory](privacy-data-inventory.md), [roadmap](privacy-security-roadmap.md), [retention](privacy-retention-recovery.md), [authorization](authorization-rebaseline.md), [rights](intellectual-property-provenance.md), [incident](incident-response.md), [disclosure](vulnerability-disclosure.md), [accessibility](accessibility-review.md), [provider review](provider-jurisdiction-review.md), [release gates](release-gates.md).

Documentation-only change. No terms acceptance, retention change, legal approval, provider setting changes, merge or deployment. No tests executed; existing CI remains applicable.
