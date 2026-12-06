# RootTrainer — Legal, Privacy & Security implementation roadmap

Status: proposed for independent review; 2026-12-06. Companion: [privacy data inventory](privacy-data-inventory.md). Preserve existing security assessment [PR #57](https://github.com/bcassidy-syseng/roottrainer/pull/57); this program uses RTPRIV identifiers so RTSEC finding references remain unambiguous. Do not silently close older findings just because a related test exists.

## Principles

Voluntary adult-oriented professional learning, not employee surveillance or a certification authority. Invite-only and free, no ad tracking, no session replay, no unnecessary collection, no new paid infrastructure. Mobile-first and accessible, no repeated legal popups or mandatory MFA overhaul. Security enforcement remains server-side. Use synthetic accounts and isolated workerd tests; never publish production data or exploitable reproduction details. Do not merge or deploy without owner review. Engineering work cannot substitute for qualified legal review.

## Burndown

| ID | Deliverable | Priority | Acceptance / dependency |
| --- | --- | --- | --- |
| RTPRIV-01 | Inventory, privacy review and evidence register | P0 | Source-backed inventory and pending deltas in this PR; independent review and dashboard confirmation outstanding |
| RTPRIV-02 | Privacy Policy and operator contact | P0 | Accurate categories, purposes, disclosures, retention, rights/request channel, provider and local storage statements; owner and legal review; public signed-out access |
| RTPRIV-03 | Terms of Service | P0 | Operator, eligibility, voluntary purpose, service and content terms, limitations subject to law, acceptable use, intellectual property, termination/contact; counsel review |
| RTPRIV-04 | Cookies & device storage | P0 | Inventory and plain-language controls, distinguish required from optional; verify legal requirements for jurisdictions served; no tracking by default |
| RTPRIV-05 | Versioned Terms acceptance | P0 | Server-authoritative version and timestamp; join flow records exact accepted version, existing users see one clear notice for material changes; public policy access; never conflate notice acknowledgment with optional consent; deletion/export and recovery remain reachable |
| RTPRIV-06 | Technical safety and acceptable use | P0 | Plain-language rules for authorized commands, backups/change controls, no workplace monitoring or secrets, user-generated content/reporting; contextual Playbook/report notices; no claim disclaimers eliminate liability |
| RTPRIV-07 | Authorization verification | P0 | Cross-reference #57 RTSEC-01–08; rebaseline against current main and pending branches; real workerd tests of auth, team/ownership/role boundaries, revocation, protected assets; no duplicate fixes |
| RTPRIV-08 | Account data export and deletion | P0 | Private authenticated export containing only requester's appropriate data; exclude credentials, other players' private data and internal secrets; explicit shared-history policy; retry-safe deletion and restore reconciliation; browser local-storage cleanup on current device and honest remote-device limitations |
| RTPRIV-09 | Retention and recovery | P1 | Agree data-specific lifetimes; distinguish logical expiry from cleanup; safe bounded maintenance, dry-run before data migration; restore does not revive deleted identities; no unlimited logs |
| RTPRIV-10 | IP, content and dependency licenses | P1 | Trace banks, source terms, fonts, art, audio, libraries and notices; AI assets provenance; resolve licensing uncertainties before public distribution; no claim of ownership beyond rights actually held |
| RTPRIV-11 | Incident response | P1 | Private incident contacts and owner playbook: containment, evidence, scope, legal notification assessment, recovery, communication; tabletop exercise, no production attack tests |
| RTPRIV-12 | Responsible vulnerability disclosure | P1 | Public contact and safe testing boundaries, private triage, no secret-bearing report in public issues; do not promise bounty |
| RTPRIV-13 | Accessibility | P1 | WCAG 2.2 AA target, keyboard/screen reader/contrast/reflow testing and manual review; no compliance claim based solely on automation |
| RTPRIV-14 | Provider and jurisdiction review | P0 | Verify Cloudflare/GitHub terms, DPA where applicable, logs, retention, data transfers and configuration; identify operator, age and regions served; counsel review of applicable law |
| RTPRIV-15 | Release gates | P1 | Require fresh inventory delta for new data/SDKs; review policy version, security tests, deletion/export/retention, license checks, WCAG regressions, provider settings and free-tier budget; document exceptions and owner sign-off |

## Proposed implementation order

1. This PR: inventory and review, no production changes. Review #57 concurrently; recheck already-landed hardening.
2. Next PR: public Legal & Privacy pages and links, private working drafts of Terms, Privacy and device-storage notice with explicit unresolved operator/contact/retention decisions. Do not publish placeholders or unapproved legal claims; release after review. Bundle acceptable-use policy and concise contextual notices; keep the login path simple.
3. Parallel high-priority security/privacy PRs: rebaseline #57 and fix outstanding confirmed issues, implement deletion completion/reconciliation and verified account-scoped export; decide retention before promising it.
4. Versioned Terms acceptance after final Terms approval; preserve access to legal notices, sign-out, recovery and deletion even when terms acceptance is outstanding. Use minimal receipts, no collecting signatures, IP history or new identity information merely for acceptance.
5. Provider/legal verification, incident response, license and accessibility reviews. Ship reviewed policies and release gates only once owner and counsel have resolved blockers.

## Owner decisions required before publishing policies (not blockers to engineering audit)

- Service operator's legal name/entity and monitored privacy/security contact.
- Intended geographic access, age eligibility and any employer relationship or use restrictions. Recommend voluntary use with no employee evaluation, ranking or discipline by employers.
- Whether use is limited to invited adult colleagues or may expand. Do not add identity or birth-date collection without a concrete need.
- Retention for inactive accounts, reports, daily/duel history and team trophies; backup/recovery handling, account requests and moderation.
- Acceptable-use and content rights policy for player-authored Playbooks, question bank provenance and source attribution.
- Actual hosting/provider agreements, jurisdiction-specific obligations and counsel's final review.

## Independent review instructions (Claude)

Review the pinned main baseline and exact pending branch deltas; inspect the full key inventory, route projections, device storage and provider assumptions. Mark each row verified, incomplete or unsupported; cite file/line evidence. Check #57 finding status against landed commits and existing tests. Challenge retention assumptions, label replacement versus anonymization, account/team deletion completeness, export scoping, report free text, device invalidation and restoration. Audit against pending monster/relic/audio and topic-assignment changes. Distinguish source inference, executed fixture result, real runtime verification and owner-only live configuration. Keep unremediated sensitive details in a private channel. Return a prioritized remediation list with concrete acceptance tests, no merge or deploy. Do not assert legal compliance or invent operator information. Use the actual reviewed policies and official legal/provider sources rather than copying unrelated templates.

## Completion definition

RTPRIV-01 is source-audit complete for the stated baseline when this document and inventory have been reviewed; live confirmation and pending changes are tracked as open. Other phases remain open. Final compliance is not a binary engineering test: the owner needs qualified legal advice, actual deployed configuration verification and approved policy wording. This PR contains no policy acceptance gate, production change, data migration or new tracking.
