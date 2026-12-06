# RTPRIV-02 / 03 / 04 / 06 — working policy drafts

**REVIEW ONLY — not approved, not effective, not served by the application.** This repository is public; do not add personal contact details, private contracts, or confidential legal advice here. No acceptance should be collected for these drafts. The signed-out product overview is deliberately separate. Baseline: main after #102; see privacy-data-inventory.md. #101 merged into #100's feature branch, and #100 into the rewards branch; #96 is still unmerged. Do not represent that stack as deployed.

## Privacy Policy — proposed text

### Who operates RootTrainer
RootTrainer is an invitation-based professional learning service. The approved policy must identify the actual operator, monitored private privacy contact, effective date and applicable geographic scope before publication.

### Information we process and why
We process the display name you choose, account ID, team and invitation/membership records to provide access and administer teams. You need not supply an employer login. Session credentials, hashed recovery and device-link secrets, passkey public credentials, credential labels and timestamps are used to authenticate, recover and secure accounts. Your device or passkey provider handles biometric verification; RootTrainer does not receive biometric templates. Network addresses are processed for service delivery and security; application rate-limit identifiers use hashing, which does not make them anonymous.

Learning records include answers, timing, confidence, review and recall history, scores, achievements, Prestige, daily challenges and optional duels. Lesson progress, favorites, playbook text and reports are stored to provide requested features, maintain continuity and correct content. Weekly encounter contributions and team progress support voluntary collaborative learning. Do not provide personal information about others, secrets, customer data or employer-confidential material in free text.

### Sharing and visibility
Your account and team settings affect what peers can see. Comparative scores, shared playbooks, duel records, participation and team totals may be visible to authorized teammates, depending on feature and policy; apparently hidden names may still be inferred in small groups. The authorized developer can administer teams, review membership and moderate reports. The service is not designed for employee surveillance, hiring, discipline or performance evaluation.

Cloudflare hosts the service and stores application data. Its infrastructure may process IP addresses and other network metadata. GitHub is used for source and build/deployment operations; routine player exports to GitHub are not part of the reviewed design. Browser/OS/passkey providers may independently synchronize credentials. Links to outside documentation lead to those providers' sites and practices. Any disclosure required by law or necessary to protect rights, safety or service security must be evaluated under applicable law and limited to what is appropriate. No application advertising trackers, sale-of-data feature, session replay or external runtime AI processing was found in the reviewed source. Confirm deployed configuration and any broader legal definition of sale or sharing before publishing an unconditional statement.

### Device storage
See proposed Cookies and Device Storage Notice below. Authentication, selected preferences, temporary state and optional offline learning use browser storage; the application does not need a third-party tracking SDK.

### Retention, security and account removal
Sessions expire after 30 days of validity and can renew; recovery credentials remain until rotation or deletion, and temporary links/challenges expire. Security counters are short-lived logically and removed by periodic-on-use maintenance. Learning and account records generally remain while the account is active; no universal retention schedule is established. Some historical results, reports and shared records may remain after removal, including former-player labels and potentially linkable identifiers. Expiry is not the same as physical erasure. Cloudflare recovery copies and disconnected browsers can retain data beyond removal. Do not claim permanent anonymization or immediate complete erasure.

The service uses access checks, HTTPS, secure cookies and credential hashing, among other safeguards, but no system is completely secure. Account includes session revocation, recovery rotation, passkey management and deletion. Account deletion currently initiates removal in separate stores; verified completion and reconciliation are part of RTPRIV-08. Access/export, correction, deletion, restriction and complaint rights vary by jurisdiction. The approved policy must identify a verified private request channel and authentication procedure, the applicable rights, response deadlines and lawful exceptions. No self-service export is represented as available today.

### Eligibility, jurisdiction and changes
The proposed service is for invited adults. Confirm age threshold and geographic availability; do not claim age verification exists. If an ineligible child is identified, follow a counsel-approved response and deletion process. Before publishing, specify applicable legal bases, transfers, rights and any regulator contact where required. Date each approved revision, communicate material changes and obtain fresh agreement only where required; never treat a privacy notice as blanket consent.

## Terms of Service — proposed text

### Service and eligibility
RootTrainer provides invite-only, voluntary learning exercises, technical references and team activities. It is not an accredited training or certification authority, a managed IT service, or an employee evaluation tool. Proposed eligibility: invited adults authorized to join their team. The final Terms must name the operator, contact, effective date and applicable jurisdiction. Access is provided without charge under the current product model. Features and availability can change, including temporary suspension for maintenance, security or capacity reasons.

### Account responsibilities
Provide a non-misleading display name, use only an invitation issued for you or your permitted group, protect credentials, and promptly notify the administrator privately if you suspect unauthorized use. Do not impersonate others, share recovery codes, circumvent access controls, scrape protected question answers, abuse invitations, or disrupt or probe systems without authorization. Follow the Safe Use rules below. Access may be restricted or terminated proportionately for abuse, security, legal obligations or service discontinuation, subject to applicable rights. Account removal and retention follow the approved privacy policy.

### Technical content and risks
Content is educational and may be incorrect, incomplete, version-specific or outdated. It is not professional advice tailored to your environment. RootTrainer does not execute commands. You are responsible for authorization, validation, testing, backups, approvals and rollback when applying technical examples. Report errors through the provided reporting function. No guarantee of exam success, certification, uninterrupted availability or suitability for any production environment is made.

### Intellectual property and contributions
RootTrainer and third-party materials retain applicable ownership and license rights. Source links do not by themselves grant redistribution rights; third-party names are used for identification, not affiliation. Users retain rights they hold in original playbooks and reports. Proposed limited permission to host, process, display to selected recipients and moderate submitted content as necessary to provide the requested service; do not submit content you lack permission to share. No transfer of ownership or broad promotional/AI-training license is proposed. Public source-code and asset licensing must be reconciled in RTPRIV-10; do not promise rights the operator cannot grant.

### Service limitations and disputes
To the extent permitted by applicable law, the service is provided as available, without guarantees of accuracy or uninterrupted operation. Nothing in these Terms excludes non-waivable consumer rights or liability that cannot lawfully be excluded. Any additional liability limitation, indemnity, governing-law or dispute-resolution clause must be drafted for the actual operator and jurisdiction by qualified counsel. No mandatory arbitration, venue, class waiver or arbitrary liability cap is assumed. Material changes will be communicated and versioned; no retrospective acceptance is implied.

## Cookies and Device Storage Notice — proposed text

| Storage | Purpose | Lifetime and control |
| --- | --- | --- |
| Host-only sign-in cookie | Authentication | 30 days sliding; sign out or clear site data; server revocation is separate |
| Local haptic preference | Optional interface feedback | Until changed or cleared |
| Local reference-copy counts | Personal command ordering on this browser, not remote analytics | Until cleared; account-scoped |
| Session topic view, round pointer and UI messages | Temporary interface/resume | Tab/session or earlier cleanup |
| Local offline identity marker | Bind offline access to the last verified account/session and feature permissions | Until replaced or cleared; persists across tabs |
| Optional session offline pack | Learning content, limited grant and pending lesson checks | Up to 24-hour content lease and 7-day sync window; discard manually or clear site data |
| Static service-worker cache | Offline shell, not intended for private API responses | Versioned until replacement or browser clearing |

Required authentication and security storage is distinct from optional personalization and offline downloads. Use available preferences and discard controls or browser site-data settings; clearing data can interrupt access or discard unsynced work. Before publication assess each storage purpose under laws in served jurisdictions. No generic consent banner or blanket strictly-necessary classification is proposed; if optional storage needs consent or opt-out, implement that control before access to it, with withdrawal and testing. Do not conflate Terms acceptance with optional consent.

## Acceptable use and technical safety — proposed text

Participation must be voluntary. No ranking, discipline or employment decision based on learning records. Use only authorized systems, environments and accounts. Verify target, version, flags, permissions and expected effects before executing commands; prefer a lab and least-privilege, follow change controls and plan backup/rollback. Do not submit passwords, tokens, private keys, confidential logs, proprietary runbooks, customer records or personal data about others. Share playbooks only when authorized. Do not harass or impersonate teammates, evade restrictions, scrape protected materials or interfere with service integrity. Report technical errors using synthetic examples; route security concerns privately to the operator without publishing exploit details or secrets. Reasonable moderation and access restriction may be necessary. These guidelines do not eliminate the operator's legal duties.

## Publication decision record (owner and qualified counsel)

- Confirm operator legal name, verified monitored contact, intended adult-only eligibility, jurisdictions, employer relationship and permitted use. No fabricated email, mailing address, effective date or legal entity.
- Approve a category-level retention schedule and deletion/export limitations; verify #57 and RTPRIV-08/09. Test account and team stores, provider restore, and disconnected devices.
- Confirm Cloudflare actual DPA/terms, settings, recovery, logs, transfers, and GitHub CI artifact retention. Determine applicable rights, legal bases, storage requirements, complaint channel and mandatory wording.
- Reconcile #96/#100/#101 and #90 when they reach main: monster/relic/encounter rewards, administrator roster/damage, personal loot/intrusion state and sound preference. Audio is local synthesis; confirm no recording or third-party playback and default-off storage. Update public overview and inventory before deploying that stack.
- Approve user-content permission and content/asset/dependency rights in RTPRIV-10; finalize safety and moderation route.
- Publish reviewed standalone accessible policies with real operator/contact and effective version; maintain policy archive and acceptance history in RTPRIV-05. Do not add an acceptance gate in this PR.

References for review:
- FTC: https://www.ftc.gov/business-guidance/resources/marketing-your-mobile-app-get-it-right-start
- FTC COPPA: https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- ICO storage rules (if applicable): https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-pecr-rules/
- Cloudflare DPA: https://www.cloudflare.com/cloudflare-customer-dpa/

## Reviewer checklist
Compare public overview and drafts to current source and actual deployment; review #102 inventory and pending stack. Verify links before/after sign-in, narrow screen reflow, keyboard focus and back navigation; check invitation and recovery flow remains unchanged. Confirm report and playbook warnings are not modal or acceptance gates. Verify legal page is static and independent of auth, contains no draft placeholders and creates no new client storage or telemetry. Test with existing unit and browser suites. Review legal obligations with counsel; no compliance certification.
