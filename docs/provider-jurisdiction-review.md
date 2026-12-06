# RTPRIV-14 — provider, jurisdiction and operating-scope review

Review date: 2026-12-06. Source baseline: #111 (a9a21e45f61d9a4ac28a1afd48938d31d8587e5f). This is an engineering and legal-readiness assessment, not legal advice, an executed contract, a determination of applicable law or a claim of compliance. Provider documentation was checked publicly; actual account contracts, dashboard settings, invoices, data locations and operator identity were not accessible for verification. Do not put private contracts, addresses, credentials or counsel correspondence in this public repository.

## Recommended initial operating scope — owner approval required

Invite-only, free, adult (18+) voluntary professional learning for US-based members; no employer-directed evaluation, recruiting decisions, surveillance, advertising, payment collection or sensitive operational data. No expansion to minors, schools, employer-managed deployments or targeted international markets without reassessment. This is a proposed launch scope, not an existing enforceable restriction or a declaration that other laws cannot apply. The owner may select a different scope after review. Do not add DOB, country, employer identity, IP geolocation or invasive age verification solely to complete this checklist. An eligibility statement and invite practices may be appropriate if approved; do not claim they independently verify age or residence. The service remains reachable from abroad and travel or VPNs are not proof of residence.

## Provider and processing register

| Provider / function | Current source evidence | Required verification |
|---|---|---|
| Cloudflare DNS, TLS, Workers, Assets and SQLite Durable Objects | wrangler.jsonc: custom domain roottrainer.app, SQLite class TriviaHub; workers.dev and preview URLs disabled; no cron; observability disabled. Accounts and team objects contain application records; request delivery includes network metadata. | Actual contracting customer/entity and accepted self-serve terms, applicable DPA and scope; account plan, region/jurisdiction, subprocessors, service/security logs, retention, support access, transfer safeguards, DNS/TLS and cache settings. |
| GitHub public repo, Actions, deployment | Manual workflow dispatch on main, environment production, standard Ubuntu runner, read-only contents permission, pinned checkout/setup actions, npm ci and test gates. No routine production player-data transfer found. | Actual account terms, public repo status, collaborators, environment protection, token scope, log/artifact retention, billing and private vulnerability intake. Never upload user exports, real logs, credentials or private incident evidence to public CI/PRs. Private security reports can contain reporter data; assess access, retention, privacy and DPA applicability before use. |
| Browser/OS and passkey provider | Same-origin app, client-side passkey ceremonies, browser storage and opt-in offline pack. No biometric template handled by RootTrainer. | Device/platform credential sync is separate from RootTrainer; do not promise provider-side deletion. Verify app behavior and distinguish provider/controller relationships. |
| External reference websites | User-initiated documentation links, not an embedded analytics or AI SDK in reviewed source. | Check pending stack for new network calls, assets, SDKs and referrer settings; destinations have their own terms. |
| Development AI tools | Content generation/review is a development workflow, not a production inference API. | Do not send real member data, secrets or employer/customer information to development tools. Verify asset/content rights separately under RTPRIV-10. |

No new service is necessary for this phase. Cloudflare is the main runtime provider; GitHub is development/deployment infrastructure and may become a private report channel, not the normal game database. Provider roles depend on actual activities and agreements. The operator generally determines application purposes, but counsel must establish controller/processor roles and whether any employer is independently involved.

## Contract and data location review

Cloudflare's public Self-Serve Subscription Agreement and customer DPA are separate reference documents. The DPA describes processor/subprocessor obligations for covered processing and its effective date depends on agreement/signature. Retrieve the terms actually governing this account, confirm whether and how the DPA is incorporated/accepted on the Free plan, document effective dates and scope, obtain any required agreement before relevant processing. Do not assume downloading a DPA executes it or that free hosting exempts an operator from contractual obligations. Review Cloudflare's current subprocessor register and relevant onward transfers; not every listed vendor necessarily handles RootTrainer data.

The Durable Objects data-location documentation distinguishes placement hints from jurisdiction restrictions. Source configuration does not establish a US-only storage or processing guarantee. Durable Object jurisdiction restrictions, where applicable, do not constrain all Worker execution or network traffic. Do not promise regional residency or move/recreate objects simply to add a jurisdiction setting: this may break identity/data access. Review actual deployment and migration implications first; do not delete existing namespaces. SQLite PITR supports recovery over the preceding 30 days; that is not evidence of the actual deletion date of every copy or universal provider-log retention. Reconcile recovery ledger and security changes per RTPRIV-09/11.

If EU/UK scope applies, evaluate legal bases, notices, rights, processor terms, transfer mechanism and assessment, security, records, incident notification and representatives/impact assessment as applicable. Do not infer that SCCs or a provider's certification automatically resolves all transfers. No paid localization product or new processor is approved.

## Jurisdiction decision register

| Topic | Assessment / owner and counsel action |
|---|---|
| US federal privacy/security | Free access does not establish exemption. Evaluate FTC jurisdiction and truthful privacy/security statements; match policy to actual practice. Do not advertise absolute security or no data collection. |
| Pennsylvania and other US states | If the operator or affected people have a PA nexus, review the Breach of Personal Information Notification Act and amendments for covered data, notice triggers and recipients. Assess other applicable state breach and comprehensive privacy laws by operator type, audience, thresholds, activities and data. Do not assume all apply or none apply solely because of small scale or no revenue. |
| Children and teens | COPPA applies to covered child-directed services and certain operators with actual knowledge of under-13 collection. Adult-oriented IT content and invitation practices are relevant but not dispositive; review monster/game aesthetics, actual audience and marketing. If child use is identified, restrict access, preserve only what is necessary, and follow an approved privacy/deletion process. No new age collection or parental consent system is included. |
| EU GDPR | Article 3 considers establishment and, for non-EU operators, relevant offering of services to people in the EU or monitoring behavior there. Free services can be in scope. Mere technical accessibility alone is not an automatic finding of targeting. Counsel checks audience and conduct before expansion; if applicable, assess Articles 5–6, 12–22, 28, 32–35 and Chapter V among others. |
| UK GDPR / PECR | Separately evaluate UK establishment/targeting/monitoring and applicable storage/access rules. Necessary and optional storage purposes differ; do not assume all first-party storage is exempt or that no analytics means no consent assessment. |
| Employment context | No employer evaluation, mandatory participation or access to individual learning dossiers. If a workplace adopts the service, reassess employer role, lawful basis, notices, monitoring, labor rules and agreements. Do not rely on employee consent without examining voluntariness. |
| Operator and commercial status | Identify actual individual/entity, location, tax/insurance and any employer affiliation/IP implications. Counsel reviews legal form, liability and terms, not determined by code. No incorporation, filing, payment or contract acceptance in this PR. |

## Dashboard evidence checklist (owner to complete privately)

Record date, reviewer, environment, sanitized evidence reference, result and next review date for each item. No secrets/screenshots containing account IDs or customer information in public issues.

- Cloudflare: Free Workers and applicable zone plan, no paid add-ons; account-level usage/billing and domain renewal distinguished from hosting; Durable Object request/compute/rows/storage limits; verify limits and actual headroom, especially maintenance/export/deletion. No automatic paid upgrade.
- Confirm current DNS/custom domain, TLS/HTTPS redirects, edge cache of authenticated APIs/assets, WAF/rate limits available on current plan, disabled preview exposure, log collection/sampling/retention and support access. observability.enabled=false does not mean provider logs do not exist.
- Review actual DPA/terms, subprocessor and transfer evidence, provider incident contacts, backup/recovery procedure and deletion limitations.
- GitHub: public repo, standard runner, Actions permissions/retention and artifact inventory; no production secrets in fork/PR jobs; production environment restricted to main, human approval where available, smallest Cloudflare token scope; confirm account recovery and private reporting.
- Security settings: dashboard-managed ROOTTRAINER_INCIDENT_HOLD, ROOTTRAINER_RECOVERY_HOLD and verified security-contact/expiry values must survive ordinary deployments. Verify in isolated test Worker first. This PR sets keep_vars=true to preserve dashboard-only bindings. Explicitly audit unexpected retained dashboard variables: preserving them is not a substitute for configuration review. Repository-defined variables remain governed by Wrangler config. Clearing a hold requires deliberate owner action; do not reset it as part of normal release. No actual dashboard edits or deployment in this PR.
- Contact and rights: identify operator and monitored privacy/security/accessibility/rights route; record how to authenticate requests, reach affected users and handle correction, export, deletion and complaints. Security reporting does not replace privacy contact.

## Sources checked 2026-12-06

Provider:
- https://www.cloudflare.com/terms/
- https://www.cloudflare.com/privacypolicy/
- https://www.cloudflare.com/cloudflare-customer-dpa/
- https://www.cloudflare.com/gdpr/subprocessors/cloudflare-services/
- https://developers.cloudflare.com/durable-objects/reference/data-location/
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/
- https://developers.cloudflare.com/durable-objects/platform/limits/
- https://developers.cloudflare.com/durable-objects/platform/pricing/
- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://docs.github.com/en/site-policy/github-terms/github-terms-of-service
- https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement
- https://docs.github.com/en/actions/concepts/billing-and-usage
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository

Legal framework:
- https://www.ftc.gov/news-events/topics/protecting-consumer-privacy-security/privacy-security-enforcement
- https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- https://www.legis.state.pa.us/WU01/LI/LI/US/HTM/2005/0/0094..HTM
- https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng
- https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-pecr-rules

## RTPRIV-15 inputs / disposition

Owner approves scope and identity, actual contract and provider settings evidence, retention schedule, verified contact, counsel applicability and final policy review. Rebaseline inventory and licensing after actual feature merges. No final terms acceptance before approval. No blanket US-only residency or global compliance claims. Add config regression and verify real Wrangler behavior under synthetic deployment, not production. Local tests, bundle and browser suites not executed by author. No merge/deploy or policy activation.
