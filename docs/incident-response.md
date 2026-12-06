# RTPRIV-11 — Incident response and containment

Status: draft for owner and independent reviewer. Baseline #108; no live incident, production actions or legal advice. Adapted to RootTrainer's voluntary learning model, sole Developer grant, private bearer operator plane, Cloudflare Workers/SQLite Durable Objects and no routine telemetry. NIST SP 800-61 Rev. 3 (April 2025) is the reference framework, not a certification.

## Prepare before release

Maintain a private, offline-accessible contact sheet: service owner/incident lead and alternate trusted contact, secure user contact route, Cloudflare account/support and billing owner, GitHub organization/repository security contact, qualified privacy counsel, insurer if applicable. Store contact details, recovery information and credentials separately in an approved password manager; do not commit them. Verify owner access to Cloudflare and GitHub from a trusted device, restricted deployment workflow, recovery credentials and a known-good revision. Establish a way to reach affected members independently of RootTrainer: the app does not require email addresses or provide a guaranteed notification channel. A verified owner contact and communication drill remain release blockers.

## Triage and classification

| Priority | Example | Initial action |
|---|---|---|
| Critical | Suspected administrator/bearer/provider compromise, cross-team exposure, ongoing unauthorized access, leaked signing/deployment credentials | Immediately contain; use trusted provider control plane, hold ordinary service access, preserve evidence, contact counsel |
| High | Compromised player account, exposed recovery/link code, private Playbook or report exposure | Suspend affected account; scope affected data and users; preserve records |
| Moderate | Service outage, suspicious repeated failures, content/rights issue without known personal-data exposure | Investigate, mitigate proportionately, escalate if evidence changes |

Times above are priorities, not notification deadlines or an uptime guarantee. Record when detected, when confirmed, when contained, affected services/data/users, confidence, and decision owner. Distinguish vulnerability, incident and legally reportable breach.

## 1. Identify and contain

- Use a trusted device and independent communication channel. Do not ask affected users to send a recovery code, passkey, session cookie, admin key or confidential technical example.
- Confirm whether issue is client, application, Cloudflare, GitHub/CI or third-party content. Avoid live exploit reproduction. Preserve minimal evidence before destructive changes where feasible; containment takes precedence over evidence when exposure is ongoing.
- For one account, bearer-only POST /api/admin/incident/account?team=TEAM with JSON {id,action:"suspend"} revokes indexed sessions, pending device link and enrollment challenge, blocks fresh authentication, and removes the Developer grant if held. Learning data and account remain. Status uses action "status"; release uses "release". Verify target identity/team privately before action; never use a display name. Ordinary cookies cannot authorize this route. The endpoint returns no credential values. Invitation redemption by a suspended issuer is blocked while suspended; known issued invitations must be reviewed/revoked before restoring that issuer. If a credential itself is suspected compromised, do not release just to let the user rotate it: keep suspended until a reviewed credential replacement/recovery procedure is available. This PR intentionally does not give the operator a new user's secret or bypass identity verification. A trusted existing factor may be used after release only if verified not implicated. Release does not restore the Developer grant.
- For broad compromise, enable ROOTTRAINER_INCIDENT_HOLD=1 on the trusted Worker configuration. Verify all ordinary APIs and protected assets return 503, health and static public information remain accessible, and only the bearer-only incident-account route is reachable. Both hold flags set means incident hold wins. No normal traffic-based maintenance under hold. Recovery-specific endpoints require the separate recovery hold, not incident hold alone. Review deployment/secret persistence before changing flags. Do not use public browser activation or create a second developer. Do not rely on the compromised bearer key if suspected leaked; use provider control plane and rotate/revoke it first.
- For provider/CI compromise, use official account recovery guidance; revoke affected API tokens/secrets, review access grants, GitHub Actions, deployment records, DNS and recent changes. Suspend deployment until trusted source and credentials are re-established. Rotating a team bootstrap code is not global session revocation. Do not disable or delete all teams, stores or user data as a routine containment step.
- Hold and suspension do not cancel requests already authorized or guarantee immediate remote deletion of offline copies. Quiesce requests, verify real runtime behavior and check for residual writes. If origin integrity cannot be trusted, remove public exposure via trusted provider controls.

## 2. Evidence and scope

Maintain an encrypted owner-only incident record: UTC timestamps/timezone, reporter/contact route, impacted revisions/deployments, affected data categories and estimated people/teams, access/acquisition/exfiltration evidence, source and hashes of collected evidence, access log of evidence handling, containment decisions and verification. Keep originals read-only when possible. Redact credentials, tokens and unnecessary personal data; use synthetic IDs in public issue reports. Existing provider logs may be unavailable or limited; do not claim complete forensics. No new persistent telemetry or incident database is introduced. Counsel should direct any legal hold, preservation exceptions and disposal schedule; record the reason, scope and owner. Avoid indefinite retention of unrelated records.

## 3. Legal and notification assessment

Promptly consult qualified privacy counsel; determine operator and affected-person jurisdictions, relevant personal-information definitions, access/acquisition and harm criteria, contractual/provider obligations, notification recipients, timing triggers and deadlines. Pennsylvania's Breach of Personal Information Notification Act and Attorney General reporting route are relevant references for a Pennsylvania operator; applicability depends on facts and the affected people. Other state/country rules may apply. Do not assume small user count, free access, lack of email or pseudonymous records removes obligations. Do not wait for complete forensic certainty if legal duties are triggered earlier. Maintain a dated decision register and counsel-approved notification plan; assess user, regulator, provider, insurer and law-enforcement notices independently. A generic public banner alone is not necessarily adequate. No hardcoded legal deadline or legal-compliance claim in this PR.

Private notification draft (fill only verified facts; counsel approves): "We are contacting you about a security incident affecting RootTrainer. We identified [verified issue] on [date/time]. The information potentially affected is [verified scope and uncertainty]. We have [confirmed containment measures]. Please [specific safe action]. We will share material updates through [verified contact channel]. Do not send passwords, passkeys or recovery codes." Do not use speculation, blame, false reassurance, promises of total erasure or unnecessary peer identifiers.

## 4. Eradicate, recover, reopen

Reproduce and fix in local synthetic fixtures; review changes independently, validate dependencies and source provenance, rotate implicated secrets using trusted channels, audit privileges and invitations. Use RTPRIV-09 recovery runbook if storage restoration is required. Capture independent deletion ledger before restore; reconcile all privacy/security changes, including suspensions, revoked grants and credentials, and prevent deleted-account resurrection. Never reset team checkpoints or restore data during incident hold; switch to recovery hold only after trusted operator decision and verification. Review outstanding deletion jobs and preservation obligations before resuming maintenance. Reopen only after owner and independent reviewer signoff: contained exposure, correct deployment, no old compromised access, ordinary user access and team isolation verified, legal communications assessed, residual risks recorded. Remove hold and verify health/auth with synthetic accounts; no automatic reopen. Monitor recurrence using existing available controls without adding paid monitoring.

## 5. Tabletop and review

Run a synthetic exercise before release and after major changes (proposed cadence: annually). Record participants, time, decisions, expected results, actual results and action owners privately. Scenarios: stolen ordinary session; compromised recovery factor (remain suspended); developer compromise with outstanding invites; bearer or deployment token exposure; suspected cross-team disclosure and notification assessment; provider outage/restore with deleted identity; user contact unavailable; interrupted containment and restart. Validate denial of stale sessions/links, preserved learning progress, wrong-team and non-operator rejection, no automatic role restoration, public static access and recovery-hold separation. The new test file is a bounded simulation, not an executed tabletop or real-runtime proof.

Open gates: actual tabletop, private contact sheet, legal review, provider control-plane practice, real workerd concurrent request verification, recovery-factor replacement design for a genuinely compromised factor, invitation revocation and post-restore suspension reconciliation. No production actions, telemetry, added paid services or scheduled jobs. Tests added, not executed locally.

## References verified for review

- NIST SP 800-61 Rev. 3: https://csrc.nist.gov/pubs/sp/800/61/r3/final
- Pennsylvania Attorney General reporting: https://www.attorneygeneral.gov/report-a-data-breach/
- Pennsylvania breach notification statute: https://www.legis.state.pa.us/WU01/LI/LI/US/HTM/2005/0/0094..HTM
- Cloudflare compromised account guidance: https://developers.cloudflare.com/fundamentals/account/account-security/secure-a-compromised-account/
