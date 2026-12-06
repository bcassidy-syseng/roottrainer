# RTPRIV-15 — production release gates

Status: implemented proposal for review, not approved for production. Baseline #112, carrying #111 correction f2009eb. No approval values populated, no deployment or live settings changed. The normal deployment workflow is intentionally fail closed once this PR is merged. Do not merge until the owner understands that ordinary deploys will be blocked while approvals are outstanding. This is a governance safeguard, not a substitute for access control or legal advice.

## Routine development vs production

Ordinary PRs: existing unit, browser and bundle tests; structural provenance check in Tests workflow; assess each data/SDK, permission, retention, rights, accessibility, provider and resource delta. Update evidence and inventory as appropriate. Pending rights or legal approval does not itself prevent ordinary development or review. Structural inventory changes do require reconciliation. Never use real player records or secret-bearing artifacts in public CI.

Production: current manual main-only workflow retains pinned Actions, npm ci, unit suite, bundle check, visual baselines and Playwright smoke suite. Before installing dependencies or passing production secrets to the deploy command, run the strict release gate. It also runs inside scripts/deploy.mjs immediately before Wrangler. Missing approvals, modified tracked files, untracked shipped source/assets/questions, incorrect ref/commit, incomplete evidence or failed strict provenance check abort deployment. No automated merge or deploy added.

The gate binds review to a SHA-256 digest of all tracked file paths and bytes except docs/release-approval.json (self-reference avoidance), and to the exact main commit via ROOTTRAINER_APPROVED_RELEASE_SHA in the production environment. This catches same-count question edits, dependency changes, new assets and source/config/doc changes even when aggregate provenance checks alone would miss them. The digest is not a signature or proof of legal approval; an authorized owner and independent reviewer must verify actual evidence. A new commit or changed content requires fresh approval, even documentation-only changes. No time-based auto-renewal or blanket exception. Review the actual proposed source and post-merge state, not just an earlier stacked branch.

## Approval procedure (owner + independent reviewer)

1. Merge prerequisites in dependency order after passing tests; reconcile pending encounter/relic/monster/audio feature stack against actual target. No production data or secrets in public reviews.
2. Resolve all gates listed in docs/release-approval.json: updated inventory, approved and published policy text, versioned Terms acceptance (RTPRIV-05 still outstanding), real-runtime auth and privacy rights tests, retention/recovery, rights and asset provenance, incident tabletop, monitored private disclosure, manual accessibility, provider/legal scope, free-tier capacity and owner/independent review. Review existing RTSEC findings; document residual risks privately. A passing test is not approval of a legal decision.
3. Update content-provenance.json from actual content/asset/dependency evidence and run npm run check:provenance and npm run check:rights-release. The latter intentionally fails until rights approval is recorded. Review exact dependencies and source licenses, not merely aggregate counts. No blanket AI artwork ownership statement.
4. In a clean candidate checkout with all candidate changes tracked, run npm run release:digest. Set reviewedDigest, policyVersion and each gate's approved status, actual UTC review date and opaque evidence ID in docs/release-approval.json. Do not commit personal information, contracts, confidential findings, screenshots of dashboard accounts, or legal advice. Keep private evidence under owner control. Commit and review the approval record; recompute digest after any other changed file or merge. A digest does not attest that the named evidence exists; independently inspect it.
5. On main after review, confirm digest matches, and record exact 40-character HEAD SHA as the production environment variable ROOTTRAINER_APPROVED_RELEASE_SHA. Protect this environment (main only, required reviewer/no self-approval where supported); restrict workflow edits, repository writes and provider token access. If unavailable, document limitations and require separate owner verification before running. No GitHub setting change is performed by this PR.
6. Manually dispatch Deploy RootTrainer only after approval. Check CI and deployed health, policy and verified security.txt, team isolation, deletion/export and release-specific smoke tests with approved synthetic accounts. Verify actual Cloudflare holds, contact expiry and dashboard config survived deployment. Review free-tier usage without enabling paid billing. If post-deploy tests fail, use incident procedures and reviewed rollback/recovery; do not blindly restore storage or clear a hold.

## Exceptions and emergencies

Record residual nonblocking risks with owner, reason, evidence, expiry and follow-up in the private release record. Mandatory approvals are not waivable by setting arbitrary status strings, blanket attestations, changing script logic or reusing an old SHA. The current workflow has no bypass flag. For urgent containment, use the trusted provider control plane and already-reviewed incident/recovery holds; no deployment is needed to change an existing operational hold binding. If a critical patch needs expedited release, obtain explicit owner/legal/security review of the exact candidate and follow applicable requirements, or keep service contained until safe. Do not introduce an unreviewed automatic emergency bypass. A direct Wrangler invocation or provider dashboard deployment outside this workflow is not prevented by repository code: restrict credentials, audit those routes and treat unauthorized release as an incident.

## Required release evidence (currently pending)

| Gate | Minimum evidence |
|---|---|
| Inventory | Current key/route/browser storage inventory and pending branch/SDK delta |
| Policies | Operator/contact, approved public versioned texts and legal review |
| Terms | Server-authoritative accepted version, minimal receipt, accessible deletion/export/recovery |
| Authorization | Reconciled RTSEC review; real runtime authorization, cross-team, revocation, concurrent operations |
| Data rights | Export scope and deletion failure/retry, backup restore drill, retention approval |
| Rights | Strict provenance plus manual exact content, code, branding, package and merged media review |
| Incident | Private contacts, tabletop, credential recovery and restoration verification |
| Disclosure | Actual private intake delivery, current RFC 9116 file, alternate route |
| Accessibility | WCAG 2.2 AA manual keyboard/AT/contrast/reflow tests and critical barrier resolution |
| Providers | Actual account terms/settings, scope, transfers and jurisdiction review |
| Budget | Current free plan and measured resource headroom; no paid services |
| Review | Owner and independent signoff on exact release, residual risks and rollback |

## Verification and known limitations

New pure validation/digest tests and source wiring assertions; existing suites remain enabled. The approved path requires protected GitHub environment settings and actual approval record; no positive production deployment is attempted. Structural provenance checks do not prove legal rights or check each source URL, and CI cannot prove human review. The release guard is not tamperproof against an actor who controls source, production credentials or environment settings. No new runtime dependencies, telemetry, account fields or hosting cost. Local full repository tests were not executed by author (repository clone unavailable in runtime); use CI and independent review. The current record deliberately blocks release until all mandatory evidence is approved.
