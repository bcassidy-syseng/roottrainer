# RootTrainer UI/UX development burndown (RTUX)

Source of truth for implementation handoffs. Original source audit: e9501b8, not a live usability study. Recheck main, open PRs and deployment before each workstream. Work sequentially; keep changes small and independently reviewable. Never merge or deploy without Bryan's authorization.

## Operating constraints

Zero-cost hosting; mobile-first charcoal/terminal-green; voluntary learning, private individual progress, Bryan as sole authorized Developer and Organizer; preserve accounts, scores, achievements and Prestige; spelling: practice. No unnecessary dependencies or requests. Claude independently reviews significant changes. Record executed commands and their results, never infer a pass. Track deployment independently of merge.

## Status snapshot — 2026-12-05

- Main inspected: `98a667da62838acdb55cf0d873428dafe5428671` (PRs #66, #67, #68, #70, #71, #72, #73 merged). PR [#65](https://github.com/bcassidy-syseng/roottrainer/pull/65) merged; its [production workflow](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47582024566) succeeded. Direct live health check unavailable in this session; workflow is evidence, not a fresh device test.
- PR #66 head `ac550677a7bef9da841bc55c74342b332627f8d9` passed Tests, Reviewdog workflow lint and [Browser and bundle verification](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47583073279): 168 Node tests and 18 browser tests passed; dry-run Worker bundle 1119.97 KiB / gzip 216.18 KiB. New branch CI pending; local clone remains unavailable. GitHub review list for #66 is empty; independent review not verified.
- PR #67 head `1fc5b2fe7e07368b0a9bf77345f34ab4ba31eae3` passed [browser and bundle CI](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47583517887): 168 Node tests and 18 browser tests passed; bundle 1119.97 KiB / gzip 216.18 KiB. No recorded GitHub review for #67. Corrected artifact 15959591946 downloaded, all 24 PNGs reviewed in contact sheets; 20 unique Git blobs match original file bytes. The three targeted defects are resolved in the corrected candidates. Latest recorded successful deployment 95a128a ([run 47588033370](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47588033370)); RTUX-01/02/03 deployed.
- PR #68 strict browser [CI](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47584132094) passed: 168 Node tests, 18 browser tests, dry-run bundle, strict snapshot flags confirmed. PR #68 merged to main at cfef402. Independent review still unverified. PR #69 passed [strict browser CI](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47584466109): 168 Node tests, 38 browser tests, dry-run bundle. It merged into the old #68 branch at 99c39c1, not main. The main-targeted integration PR copies exactly the tested application and browser test files, with a tracker update.
- Open PRs inspected: #64, #60, #58, #57, #56, #51, #43, #39, #38, #37, #15. #65 already incorporates #64's placement change; do not duplicate or close #64 without review.
- Existing coverage: e2e/game.spec.js (account, passkeys, quiz resume, topic and leaderboard layouts, reference, lessons, policy settings); test/competition.test.js (real Worker policy, projections, aggregate threshold); browser.yml and deploy.yml already run Playwright and bundle checks. New tests target missing player-view matrix and visual candidate workflow.
- Completed tasks: **0/72** (completion requires verified acceptance and review). RTUX-01 is merged and deployed; RTUX-02 and RTUX-03 are merged. RTUX-04 and RTUX-05 are merged; RTUX-06 is merged; RTUX-07 integrated into main by #77; RTUX-08 and RTUX-09 are integrated into main by #79, with both CI checks passed. RTUX-10 through RTUX-12 merged into main by #80–82, with both CI checks passed on each. Independent review remains required. Independent reviews remain unverified.

Status key: TODO = not started; REVIEW = implementation proposed, awaiting CI/independent review; PARTIAL = acceptance not yet fully satisfied; DONE = verified and reviewed. Deployment is separate. Each row is an acceptance criterion, not merely a coding activity.

## PR and verification ledger

| Workstream | PR | Executed verification | Independent review | Deployment |
|---|---|---|---|---|
| RTUX-01 | [PR #66](https://github.com/bcassidy-syseng/roottrainer/pull/66) (merged) | 168 Node tests, 18 browser tests, dry-run bundle, workflow lint passed on PR head | No recorded Claude review; screenshot review found defects | Not deployed (last successful deploy e9501b8) |
| RTUX-01B | [PR #67](https://github.com/bcassidy-syseng/roottrainer/pull/67) (merged) | 168 Node tests, 18 browser tests, bundle dry-run passed; corrected artifact reviewed | Claude review not independently verified | Not deployed |
| RTUX-01C | [PR #68](https://github.com/bcassidy-syseng/roottrainer/pull/68) | 24 original PNGs; 168 Node and 18 browser tests passed with strict snapshots; bundle and lint passed | Merged; Claude review unverified | Not deployed |
| RTUX-02A | [PR #69](https://github.com/bcassidy-syseng/roottrainer/pull/69) | 168 Node and 38 browser tests passed; merged into old feature branch only | Claude review unverified | Not deployed |
| RTUX-02A integration | [PR #70](https://github.com/bcassidy-syseng/roottrainer/pull/70) (merged) | 168 Node and 38 browser tests passed; strict snapshots | Claude review unverified | Not deployed |
| RTUX-02 consolidated | [PR #71](https://github.com/bcassidy-syseng/roottrainer/pull/71) | 168 Node + 68 browser tests passed on corrected head 02d88c6 (run 47587629128); combined main CI 47588019455: 171 Node and 72 browser tests passed | Merged; Claude review unverified | Deployed 95a128a |
| RTUX-03 | [PR #72](https://github.com/bcassidy-syseng/roottrainer/pull/72) | Candidate run 47587064819: 170 Node and 12 team-mode browser tests passed; 16 revised PNGs, eight unchanged Competitive hashes; merged at 1db761d with 171 Node + 42 browser tests passing (run 47587586906) | Claude review unverified | Deployed 95a128a |
| RTUX-04 | [PR #73](https://github.com/bcassidy-syseng/roottrainer/pull/73) | Candidate run 47588278058: 171 Node + 30 focused browser tests passed; 12 revised Home PNGs committed, 12 unchanged team PNGs verified; final strict CI run 47588591634 succeeded; merged at 98a667d | Claude review unverified | Deployed 98a667d (run 47589078233 succeeded) |
| RTUX-05 | [PR #74](https://github.com/bcassidy-syseng/roottrainer/pull/74) | Candidate run 47589317649: 171 Node + 32/34 focused browser tests; Grid-only overflow corrected; 12 revised Home PNGs committed and 12 unchanged team PNGs verified; final PR Tests and [strict browser/bundle CI](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47589726607) passed; merged at 2571c82 | Claude review not independently verified | Production verification pending |
| RTUX-06 | [PR #75](https://github.com/bcassidy-syseng/roottrainer/pull/75) merged to main | Strict CI result recorded in PR checks | Independent review unverified | Deployment unverified |
| RTUX-07 | [PR #77](https://github.com/bcassidy-syseng/roottrainer/pull/77) merged to main | Tests and browser/bundle passed | Independent review unverified | Deployment unverified |
| RTUX-08 | [PR #78](https://github.com/bcassidy-syseng/roottrainer/pull/78), integrated into main by #79 | Tests and browser/bundle passed | Independent review unverified | Deployment unverified |
| RTUX-09 | [PR #79](https://github.com/bcassidy-syseng/roottrainer/pull/79) merged to main | Tests and browser/bundle passed on 69fe9c6 | Independent review unverified | Deployment unverified |
| RTUX-10 | [PR #80](https://github.com/bcassidy-syseng/roottrainer/pull/80) merged to main | Tests and browser/bundle passed on 845e643 | Independent review unverified | Deployment unverified |
| RTUX-11 | [PR #81](https://github.com/bcassidy-syseng/roottrainer/pull/81) merged to main | Tests and browser/bundle passed on 8f00f06 | Independent review unverified | Deployment unverified |
| RTUX-12 | [PR #82](https://github.com/bcassidy-syseng/roottrainer/pull/82) merged to main | Tests and browser/bundle passed on b709924 | Independent review unverified | Deployment unverified |
| RTUX-13 | [PR #83](https://github.com/bcassidy-syseng/roottrainer/pull/83) merged to main | Tests and browser/bundle passed on 3e77746 | Independent review and naming decision unverified | Deployment unverified |
| RTUX-14 | [PR #84](https://github.com/bcassidy-syseng/roottrainer/pull/84) merged to main | Tests and browser/bundle passed on 6f8c604 | Independent review unverified | Deployment unverified |
| RTUX-15 | [PR #85](https://github.com/bcassidy-syseng/roottrainer/pull/85) merged to main | Tests and browser/bundle passed on 9c3e146 | Independent review unverified | Deployment unverified |
| RTUX-16 | [PR #86](https://github.com/bcassidy-syseng/roottrainer/pull/86) merged to main | Tests and browser/bundle passed on d049644 | Independent and manual accessibility review unverified | Deployment unverified |
| RTUX-17 | [PR #87](https://github.com/bcassidy-syseng/roottrainer/pull/87) merged to main | Tests and browser/bundle passed on b96c6f4 | Independent review unverified | Deployment unverified |
| RTUX-18 | [PR #88](https://github.com/bcassidy-syseng/roottrainer/pull/88) merged to main | Both checks passed on 2a09c19 | Claude review and offline acceptance unverified | Deployment unverified |

Update ledger with actual PR URL, head SHA, exact commands, CI run links, outcomes, reviewer findings, merge SHA and production workflow when known. For unfinished rows add a follow-up PR rather than declaring DONE. All TODO workstreams inherit no PR, no verified tests, review pending, not deployed.

## Phase 1 — Stability and team culture (P0)

### RTUX-01 — Regression testing

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-01-A | Deterministic browser fixtures: fixed synthetic responses and no production credentials or state. | REVIEW |
| RTUX-01-B | Visual regression: capture candidates, independently review and commit baselines, enforce comparisons in CI. | REVIEW |
| RTUX-01-C | Responsive matrix: verify 320, 360, 390, 412, 768, 1024 and 1280 CSS px; no clipping or invalid navigation targets. | REVIEW |
| RTUX-01-D | All competition modes: player-facing Home, team view and direct links plus real API policy coverage. | REVIEW |

### RTUX-02 — Application reliability

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-02-A | Stale responses cannot overwrite a newer route or account; test delayed successes and errors. | REVIEW |
| RTUX-02-B | Connection loss has actionable retry and keeps the active view and local work. | REVIEW |
| RTUX-02-C | Reload/interruption resumes the same round, question and committed answer without duplicate scoring. | REVIEW |
| RTUX-02-D | Expired sessions and transport failures have distinguishable UI and recovery. | REVIEW |

### RTUX-03 — Healthy team culture

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-03-A | Collaborative terminology and stats support private, voluntary learning. | REVIEW |
| RTUX-03-B | Remove avoidable competitive emphasis without removing personal scores. | REVIEW |
| RTUX-03-C | Review small-team aggregate and repeated-observation inference; document and test mitigations. | REVIEW |
| RTUX-03-D | Verify policy in all player views, deep links and APIs, including mode changes. | REVIEW |

## Phase 2 — Core learning experience (P1)

### RTUX-04 — Home page improvements

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-04-A | Reduce visual clutter at 320px without removing core access. | REVIEW |
| RTUX-04-B | Show at most one relevant private next-step recommendation. | REVIEW |
| RTUX-04-C | Prioritize an open round or missed questions over generic prompts. | REVIEW |
| RTUX-04-D | Quick Reference and Daily Challenge remain directly accessible. | REVIEW |

### RTUX-05 — Topic browsing

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-05-A | Offer an optional compact list without losing the existing view. | REVIEW |
| RTUX-05-B | Search topics locally by label and useful synonyms. | REVIEW |
| RTUX-05-C | Group related subjects with understandable labels. | REVIEW |
| RTUX-05-D | Coming-soon topics take less space and are clearly distinguished. | REVIEW |

### RTUX-06 — Dedicated topic hubs

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-06-A | Dedicated routable topic views replace overloaded sheets. | REVIEW |
| RTUX-06-B | Lessons, practice and challenges have clear voluntary entry points. | REVIEW |
| RTUX-06-C | Relevant reference commands link into Quick Reference. | REVIEW |
| RTUX-06-D | Personal topic coverage and progression remain private and accurate. | REVIEW |

### RTUX-07 — Persistent lesson progression

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-07-A | Save completed lessons per authenticated account; preserve all other progression. | REVIEW |
| RTUX-07-B | Synchronize across devices with account isolation and tested conflicts. | REVIEW |
| RTUX-07-C | Resume unfinished lessons after reload and on other devices. | REVIEW |
| RTUX-07-D | All lessons remain freely navigable without mandatory gates. | REVIEW |

### RTUX-08 — Question interface

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-08-A | Confidence and uncertainty choices are clear and nonpunitive. | REVIEW |
| RTUX-08-B | Show difficulty and version where applicable without inventing metadata. | REVIEW |
| RTUX-08-C | Long questions and code remain legible and scroll locally. | REVIEW |
| RTUX-08-D | Compare inline and fixed feedback; document choice and mobile checks. | REVIEW |

### RTUX-09 — Results and review

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-09-A | Learning outcomes lead; personal score remains available. | REVIEW |
| RTUX-09-B | Recommend targeted practice from missed or uncertain items. | REVIEW |
| RTUX-09-C | Preserve original code and version in review snapshots. | REVIEW |
| RTUX-09-D | Filter incorrect and uncertain answers separately. | REVIEW |

### RTUX-10 — Knowledge retention

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-10-A | Design private, testable spaced-review scheduling. | REVIEW |
| RTUX-10-B | Track recall separately from exposure with clear definitions. | REVIEW |
| RTUX-10-C | Provide voluntary private review queue and resumption. | REVIEW |
| RTUX-10-D | Mastery and Prestige remain distinct; preserve existing earned progress. | REVIEW |

## Phase 3 — Cohesion and personalization (P2)

### RTUX-11 — Quick Reference

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-11-A | Personal favorites persist within account scope. | REVIEW |
| RTUX-11-B | Search synonyms and task intent without extra network calls. | REVIEW |
| RTUX-11-C | Ordered troubleshooting recipes preserve safety and sequencing. | REVIEW |
| RTUX-11-D | Reference entries link to relevant lessons and topics. | REVIEW |

### RTUX-12 — Personal progress dashboard

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-12-A | Consolidate private learning stats with meaningful labels. | REVIEW |
| RTUX-12-B | Show earned achievements and Prestige without changing records. | REVIEW |
| RTUX-12-C | Respect current team-policy visibility everywhere. | REVIEW |
| RTUX-12-D | Obtain Bryan's approval before changing bottom navigation. | REVIEW — no navigation changes proposed; approval gate preserved |

### RTUX-13 — Achievements and Prestige

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-13-A | Prioritize recently earned awards. | REVIEW |
| RTUX-13-B | Show attainable milestones without pressure. | REVIEW |
| RTUX-13-C | Complete catalog remains reachable but secondary. | REVIEW |
| RTUX-13-D | Review seniority-based names with Bryan; preserve underlying rank and records. | REVIEW — proposal documented; Bryan's naming decision pending |

### RTUX-14 — Account and team administration

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-14-A | Separate personal settings from administrative actions. | REVIEW |
| RTUX-14-B | Consolidate security and session controls without weakening authorization. | REVIEW |
| RTUX-14-C | Developer-only admin area is server-authorized and inaccessible to other roles. | REVIEW |
| RTUX-14-D | Team policy is discoverable and its implications understandable. | REVIEW |

### RTUX-15 — Shared design system

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-15-A | Consolidate overlapping CSS and tokens without visual drift. | REVIEW |
| RTUX-15-B | Standardize button, card and tab states. | REVIEW |
| RTUX-15-C | Standardize navigation and utility icons with accessible labels. | REVIEW |
| RTUX-15-D | Unify loading, empty and error states with meaningful recovery. | REVIEW |

### RTUX-16 — Accessibility preferences

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-16-A | Independent haptic preference persists and is respected. | REVIEW |
| RTUX-16-B | Keyboard flows and focus restoration verified. | REVIEW |
| RTUX-16-C | Text scaling, contrast and screen reader behavior audited and tested. | REVIEW |
| RTUX-16-D | Reduced motion and 44px mobile touch targets verified. | REVIEW |

### RTUX-17 — Duel participation controls

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-17-A | Private opt-out prevents incoming challenges at the API. | REVIEW |
| RTUX-17-B | Limit repeated unwanted challenges without punishing declines. | REVIEW |
| RTUX-17-C | Decline is frictionless and voluntary. | REVIEW |
| RTUX-17-D | Verify participant privacy and team-policy enforcement. | REVIEW |

## Phase 4 — Offline capabilities (P3)

### RTUX-18 — Secure offline learning

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-18-A | Cache only authorized reference content; no cross-account leaks. | REVIEW |
| RTUX-18-B | Previously authorized lessons are usable offline. | REVIEW |
| RTUX-18-C | Reconnection sync is idempotent and resolves conflicts safely. | REVIEW |
| RTUX-18-D | Account isolation, logout invalidation and stale cache behavior tested. | REVIEW |

## Current handoff — RTUX-01

PR #66 introduced deterministic fixtures and the browser matrix. PR #67 fixed the visible raw CSS, Friendly tab sizing and clipped Collaborative aggregate headings discovered in initial artifact 15958314699. Both merged and their CI passed. RTUX-01C commits the corrected 24 original screenshots from PR #67 artifact 15959591946 (run 47583517887, head 1fc5b2f). All original widths were checked; 20 unique Git blob IDs were verified against the downloaded PNGs, including four identical Friendly/Competitive Home pairs. A temporary branch-only read-only workflow transferred synthetic image bytes; it is removed in the final tree, grants no write permission, and is not part of the PR diff. Browser and deployment test gates set RT_REQUIRE_VISUAL_BASELINES=1 and --update-snapshots=none. Strict CI and Claude independent review must pass before RTUX-01 is marked DONE. No application code changes in this baseline PR. Do not merge or deploy automatically.

### Visual review procedure

Run in pinned Playwright Chromium + Ubuntu 24.04 CI. The browser tests compare all 24 committed Linux snapshots, three modes, two surfaces, four screenshot widths (320, 390, 768, 1280). Missing files fail in strict mode; mismatches beyond 0.5% differing pixels fail, including image-size mismatches. Structural responsive and behavior assertions still run at all seven widths; visual tolerance is not proof that small semantic details are correct. CI saves candidates and failures for 3 days. Do not auto-accept or blindly regenerate screenshots. For intentional UI changes, review current and proposed screenshots in the same Linux environment; update only affected baselines in the same PR and document rationale. Use the existing import helper for a fresh empty snapshot directory, not to overwrite reviewed files. Local non-Linux runs may lack platform-matched snapshots; only the Linux CI gate is authoritative. No production account data or credentials in captures.

Known scoped follow-ups retained for later workstreams: Friendly self row currently reads “You (you)” (03/12); at 320px long topic names break within words and Competitive names may ellipsize (05/12/16). Baselines describe current tested behavior, not final design approval.

Local verification (with existing browser workflow's local-only .dev.vars): npm ci; npm test; npm run check:bundle; npx playwright install chromium; RT_REQUIRE_VISUAL_BASELINES=1 npm run test:browser -- --update-snapshots=none on Linux. Use a fresh local Worker state. No local repository clone was available in the assistant environment. Record actual CI execution separately.

## RTUX-02A handoff (draft)

Route revision/account/hash guard prevents superseded read-view completions and errors (Home, Reference, lessons, boards, Achievements, Duels/detail, Review, round resume), including returning to the same hash. Round resume builds local state until its active response is ready. Selected delayed action results (start round, duel decline/rematch/send, device-link QR) are guarded; committed server actions are not canceled or rolled back. Confirmed current-account 401 still signs out; a response from a replaced account cannot clear the newer session. Scope deliberately excludes in-flight answer/next mutations, account mutation completion, Prestige actions, reconnection and boot session distinction; address in RTUX-02 follow-ups before marking 02-A complete. Browser tests use held synthetic requests and JSON-consumption markers rather than fixed sleeps. No new network requests/dependencies or deliberate appearance changes. #68 strict visual CI passed and merged to main. #69 passed 38 browser tests but merged into the obsolete feature branch. Integration is now explicitly main-targeted. Do not merge or deploy automatically; independent review is unverified. Future PRs target main only; if a prerequisite is outstanding, prepare a branch and open its PR after the prerequisite reaches main.

## RTUX-02A round-action follow-up (prepared branch)

Branch rtux/02a-round-actions is based on the main-targeted PR #70 head. Do not open a stacked PR or merge it into a feature branch. Open against main only after #70 is integrated; recheck the actual main tree. This follow-up serializes per-account start, resume-next, answer and Continue requests, waits for a pending action when returning to play, and prevents stale responses from modifying the visible route or newer account. Server writes are never canceled or replayed automatically. Success receipts are retained only for the same account/round; an off-view ambiguous failure invalidates that round's cached state for server reconciliation on resume. A final receipt updates LAST for the same account. Existing server recovery tests cover idempotent same-answer receipts. Four new browser cases per project cover answer success/failure, Continue and expiration while pending. New branch CI pending; no local clone. Account mutations, Prestige/report dialogs, boot and connection recovery still require follow-up. No backend or scoring changes.

## RTUX-02 consolidated handoff

One main-targeted PR for the remainder of the reliability workstream. Prior prepared branch f5ec3bc passed [CI](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47585314222) (168 Node and 46 browser tests), including delayed mutations. Consolidated implementation: route/account guards, serialized round writes, explicit read retries and bounded requests, exact-answer retry after ambiguous response, server-backed round resume, same-account tab-scoped opaque round pointer for matching final results after reload, separate session-check failure UI versus confirmed 401, and guards for delayed report/Prestige/account actions. No scoring or schema changes; no background write retries, extra dependencies, persistent question content or credentials. Unsubmitted selections are not promised to survive reload. SessionStorage can be blocked; open rounds still recover from server and Review remains available. Final-result matching only applies when the remembered round is the latest server receipt. New test cases include boot offline/401, review retry, answer/next response loss and final-result recovery. Strict CI pending; independent review required before marking DONE. All four workstream acceptance criteria are in REVIEW, not verified complete.

## RTUX-03 — Healthy team culture (merged; review unverified)

Collaborative intentionally publishes no activity-dependent team aggregates (not even contributor counts or suppression thresholds). A fixed compatibility response replaces the old live /api/team-progress totals for every mode. Team Progress shows only the requesting player's existing statistics and shared learning entry points. Friendly boards show completed rows only for each period with at least five eligible contributors; names are masked, ranks recalculated, and personal daily rank/denominator removed outside Competitive. Friendly is not an anonymity guarantee: timing, cohort membership and external knowledge can still identify people. Competitive is unchanged. Historic scores, achievement/Prestige data and current rounds are retained. Direct duels are participant-only by design; discovery in noncompetitive modes uses team membership rather than evidence of prior play. Membership is still disclosed to teammates with duel access; invitations/decline and optional participation remain, opt-out/repeated invitation design is RTUX-17. No live revocation of data already seen: authenticated responses carry current policy, board tab changes reload, and foreground return revalidates sensitive views. No polling. Directory membership changes still disclose membership, not activity. The change allows invitations to previously inactive team members; explicit opt-out and anti-harassment controls are deferred to RTUX-17. Policy is checked at request admission; an in-flight prior-authorized response or previously copied data cannot be retroactively erased. New API/fixture checks cover cohorts, repeated observations, membership, cross-team access and mode changes. Intentional visuals: candidate run 47587064819 (artifact 15961310176) passed 12 team-mode browser tests. Reviewed mobile and desktop previews; verified all 16 changed PNG Git hashes against original artifact bytes and all eight Competitive PNGs are byte-identical to the prior baselines. Candidate capture/transfer took place on an isolated read-only branch, not in the PR. Strict CI remains unchanged and must pass; Claude independent review still outstanding. PR #72 merged first. PR #71's branch incorporates that exact main tree, preserves strict visual baselines and all server privacy rules, and combines bounded requests/session handling with the current-policy header and collaborative celebration suppression.

### Deferred audit notes

Session-only lesson completion (07); review code retention (09); stale async views and offline authentication confusion (02/18); service worker fallback-only (18); competitive emphasis and inference risks (03); seniority-like Prestige titles (13); account responsibilities (14); overlapping CSS (15); audio currently no-op (review in 16; do not add sound without approval).

### PR #71 CI failure review

Original head 803c954: 168 Node tests passed, strict browser runs 47586304954 and 47586312242 both reported 64 passed / 2 failed (one case in mobile and desktop). Downloaded failure artifact 15960841969 and inspected error-context.md and network trace: after interrupted /rounds/open and /next, the resumed /rounds/open returned none; the new round-pointer reconciliation GET /api/rounds/last hit the fixture fallback 501. The real Hub.lastResult returns {none:true} when no receipt exists. Corrected fixture explicitly returns that server response; verifies exactly one receipt lookup, Home route and pointer removal. Added separate test for connection loss during receipt lookup and explicit retry recovering the matching result. No production code, workflow, timeout, screenshot baseline or scoring change. Expected 68 browser executions; final CI pending. Claude review still required.

Combined integration: #71 corrected standalone head 02d88c6 passed 168 Node and 68 browser tests; #72 merged main 1db761d passed 171 Node and 42 browser tests. Non-destructive merge commit with both parents; retain all main files including fixture revisions and 16 new PNGs. Expected combined 171 Node and 72 browser tests; not verified until CI finishes. No main update or deployment.

## RTUX-04 implementation

One main-targeted PR. Compact Home-only summary and action stack; one optional Continue learning recommendation derived exclusively from existing /categories and /me data: open round (including active daily), then missed/guessed questions if practice enabled, then first partially explored eligible topic or first unseen eligible topic in catalog order. No suggestion if nothing eligible. No writes until an explicit user action; existing start conflict safeguards remain. Quick Reference and Daily stay directly accessible when enabled; completed daily remains visible with own results, leaderboard follows it; secondary missed practice remains accessible when a round takes priority. Keep topic grid/order, all core modes, achievement/Prestige entry points, Duels at bottom and current bottom navigation unchanged. No extra requests, storage, dependencies, backend or scoring changes. A stale open ID is reconciled by existing round-resume logic, not a new Home request. Topic recommendation is a coverage hint, not a mastery assessment. Mobile layout and recommendation tests; strict visual gates unchanged, candidate review required before baseline replacement. All four tasks REVIEW pending CI and independent review.

Verified current main 95a128a: 171 Node and 72 browser tests passed, bundle 1121.40 KiB / gzip 216.60 KiB; deployment job 47588033370 succeeded. RTUX-04 adds 11 recommendation cases across two projects (22 expected executions) without changing that baseline coverage. Direct daily start and unavailable daily states have explicit browser tests.

RTUX-04 visual candidate run 47588278058 (artifact 15961586960) passed 171 Node tests and 30 focused browser tests, including 18 new recommendation executions at that revision. The later two daily-action cases add four further executions; final strict suite expected 94. Reviewed actual mobile and desktop previews; all 12 new Home PNG blob hashes match the original artifact; all 12 team-page PNGs are byte-identical to RTUX-03. 390px Collaborative full-page capture reduced from 3102px to 3003px. Candidate capture and read-only image transfer were isolated from the PR branch; strict browser and deployment workflows remain unchanged. Existing awkward topic-name wraps at 320px are retained for RTUX-05, not introduced here. Independent review outstanding.

## RTUX-05 implementation

One main-targeted PR. Compact rows are default; original two-column Grid remains a one-tap option. Only presentation preference is retained in tab sessionStorage; search text is not persisted and resets when Home is rebuilt. Local case/punctuation/diacritic-normalized multi-term search uses labels, IDs, subject groups and curated synonyms; no requests, remote indexing or search telemetry. Groups: Core skills & mixed practice, Automation, IT service management, Ubuntu troubleshooting, Technical labs, Other subjects fallback. Within-group catalog order preserved. Upcoming topics are noninteractive short rows under Coming soon, matching search; do not conflate disabled team features with future content. Available lesson-only topics remain accessible even when the quiz bank is not ready; topic sheet suppresses unavailable quiz/practice actions. Personal progress/Prestige, privacy, recommendation and other Home access retained; existing grid geometry tested with explicit selection. New mobile/desktop catalog tests; strict baseline changes limited to Home. All four tasks REVIEW until CI and independent review. No migrations/dependencies or new hosting costs.

RTUX-04 deployment 47589078233 and main strict CI 47589051415 succeeded. RTUX-05 implementation head 6b2225e passed initial Node CI (47589291418); candidate capture 47589317649 and final visual gate verification pending. Expected total browser executions 106 (94 prior + 12 new).

Focused run 47589317649: 171 Node tests and bundle passed; 32/34 browser tests passed. All catalog and team-mode tests passed, but both live grid-layout cases detected overflow at 320px. Trace (artifact 15961403158) identifies the first and fourth troubleshooting tiles (SSH and Network Troubleshooting). Restored original Grid overflow-wrap:anywhere; Compact layout continues to use full-width, normally wrapping text. Added topic IDs to the existing overflow assertion diagnostics; no assertion weakened. Compact candidate screenshots are unaffected by the Grid-only correction. Final strict CI must verify the correction.

Visual candidate artifact 15962271024: inspected 320px and desktop Compact previews. All 12 revised Home PNG Git blob hashes match original bytes; all 12 team-page PNGs byte-identical to previous approved baselines. Collaborative full-page height at 390px fell from 3003px to 2277px (24.2%); at 320px from 3116px to 2461px (21%). These Compact screenshots are unaffected by the subsequent Grid-only CSS correction. Candidate capture and read-only transfer confined to separate nonmerge branch; strict visual and deployment workflows unchanged. Final CI expected 106 browser executions; review required before merge.

### RTUX-08 decision record — feedback layout

| Alternative | Strengths | Risks |
|---|---|---|
| Fixed bottom feedback (previous) | Immediate visual response, Continue near thumb | Occludes answers at short heights; nested scrolling and spacer calculations; lengthy explanations compete with viewport |
| Inline feedback (selected) | Natural document flow, no answer overlay or nested vertical scroll; keyboard focus on outcome; explicit Continue after explanation | More page scrolling on long questions; Continue may be below fold |

Keep the round progress bar sticky, but put confidence, Check answer and feedback in the normal flow. Bring the feedback heading into view with scroll margin and focus; never auto-advance. The server's current speed bonus and guess semantics remain unchanged. Confidence is optional; both skipped and explicitly confident map to the existing false guess flag, with no new tracking. Use only authored difficulty/version, omitting unknown metadata; pre-existing feedback snapshots may lack version/difficulty. Full review snapshot changes remain RTUX-09. Test matrix: 320/360/390/412/768/1280 widths, 568px short viewport, long unbroken text, local code scrolling with indentation, minimum 44px controls, focus and retry. Synthetic stress test and real server unit coverage added; actual results pending CI. No baseline overrides or relaxed regression thresholds.

### RTUX-09 decision record — results and review

- Lead with correct count, incorrect count, and explicitly marked uncertainty; the latter two may overlap. Do not infer confidence, mastery, or missing historical metadata. Retain personal points, combo and policy-governed competition details in a collapsed details panel; awards and Prestige retain their existing mechanics. Remove automatic end-of-round confetti, not achievement grants.
- Targeted practice uses the authenticated account's **latest completed receipt** and explicit receipt ID, with no arbitrary submitted question IDs. Deduplicate incorrect or explicitly uncertain question IDs, skip removed/pulled content, use the current reviewed question bank for new practice, and keep existing daily/open-round safeguards and practice feature gate. No background scheduling, new service or score changes. Stale receipts are rejected with a prompt to reopen Review.
- Review always reloads the latest receipt. Store original code/version with accepted answers and include only saved metadata in new recaps. Historical finished receipts and legacy in-flight answers without recorded metadata remain readable; never backfill from the live bank. Existing receipt retention (latest completed round only) is unchanged.
- Independent All / Incorrect / Not sure filters use original row indexes for reporting. Browser tests cover all competition modes, filtered report selection, 320–1280px, local code scrolling, optional practice, reload and empty filter. API/unit tests cover exact targets, privacy, stale IDs, removed questions, no points and snapshot preservation. CI acceptance pending; no baseline overrides.

### RTUX-10 decision record — private knowledge retention

- Use the server clock, exact elapsed intervals and deterministic oldest-due-first ordering, with question ID as a tie breaker. A first correct answer schedules one day. Correct, not-marked-uncertain answers when due advance through 1/3/7/14/30/60 days (cap 60); early correct answers do not advance or defer the next review. Incorrect answers reset to a 10-minute interval; correct answers marked Not sure reset to one day. A correct answer after a lapse starts at one day. No automatic reminders, mandatory sessions or daily penalties.
- Recall evidence begins with actual selected answers accepted after this feature ships, including regular rounds and Practice. Exposure and previous scores/Prestige are not recall evidence; omitted optional confidence is not treated as a confidence measurement. Track distinct answered questions, questions with at least one correct non-uncertain due recall, and questions currently on an interval of at least seven days and not due. These are descriptive signals, not validated mastery or rank.
- Private Knowledge review route, gated by the existing practice feature, presents due counts, optional topic breakdown and a start/resume control. Sessions use at most ten due questions from the current reviewed bank, excluding pulled or missing IDs; use the existing account-scoped open-round and receipt machinery, including daily-round safeguards. Scheduled reviews do not change points, achievements, Prestige, existing coverage or the missed-question practice list. Existing round types retain their original scoring and progression behavior while supplying recall evidence. A new review is never started by simply viewing its queue.
- Store bounded per-player shards in the existing team Durable Object: 32 stable hash buckets, at most 256 records per bucket; prune removed questions on writes, then evict least recently answered if a bucket exceeds its cap. No new databases, dependencies, cron jobs or paid services. Delete the player's shards on account removal; no peer access, team aggregate or board projection. Recall records are associated with stable question IDs; content changes under an existing ID do not automatically reset recall evidence. Current storage bounds comfortably cover the current bank; future bank growth and question revision policy should be reviewed.
- Tests: deterministic clock/intervals, receipt idempotency, no exposure-only evidence, no early advancement, due-only selection, short sessions, reload/resume, score/Prestige/achievement/coverage isolation, missing/pulled exclusion, account/team isolation, account removal, practice feature gate, responsive 320–1280px layout and voluntary start. CI acceptance pending. Existing strict gates and screenshot baselines unchanged.

### RTUX-11 decision record — Quick Reference

- Personal favorites use account-scoped canonical storage and the existing session/feature transaction, with validated known IDs, idempotent desired-state changes, last committed write wins for the same ID, independent IDs merge, and deletion on account removal. No search text, clipboard contents or command text is stored. Favorites sync on revisit/reload; no live push or offline write queue. Existing device-local copy counts and stable top-five ordering remain unchanged. Failed saves are not reported as successful.
- Authored intent synonyms and modest stop-word removal run entirely against the already-loaded reference catalog. No remote search, requests on keystrokes, analytics or new content service. Category and favorite filters compose. Search is deliberately not a natural-language model; unsupported queries may return no matches.
- Seven ordered, optional diagnostic recipes (disk space, failed services, SSH, DNS, incident logs, boot delays, Ansible scope) reference the existing command library and retain its notes. Preconditions, per-step purpose, active-probe warnings and stop/escalation guidance are explicit. No bulk copy, execution, or automatic remediation; state-changing commands remain separate from recipes. Use trusted environments and verify scope and authorization; no recipe guarantees a safe or successful outcome.
- Reference entries link to existing topic hubs and curated applicable lessons, with current UI feature gates and existing route reauthorization. Only relevant existing lessons are linked; no invented content. No navigation changes, dependencies or paid services.
- Regression coverage: local search and recipe integrity; known IDs/linked sessions/idempotent saves/privacy/CSRF/deletion and feature gates; mobile/desktop favorites, failure recovery, local filters, ordered individual copy, learning links and narrow widths. CI pending; strict baselines unchanged.

### RTUX-12 decision record — private personal progress dashboard

- Dashboard is available from Home's existing personal summary (now an accessible link) and an explicit My progress link in Account. No bottom-navigation changes, additional tab, renaming, or approval assumed; any future bottom-navigation proposal requires Bryan's explicit approval. Existing Home layout and screenshot baselines are intentionally preserved.
- Separate current active-bank recorded coverage (including legacy exposure), distinct scored-correct history, new spaced-recall evidence and saved lesson knowledge checks. Exclude removed/pulled questions from the dashboard coverage denominator and counts. Scored totals are completed category and daily rounds, not Duels or Practice; show them in a collapsed historical panel. An empty denominator displays unavailable rather than fake accuracy. No mastery score, job-performance claim, team comparison or required target.
- New authenticated read-only `/api/progress` endpoint assembles only the caller's records. It does not initialize achievements, grant awards, mutate Prestige, read peer records, or backfill recall. Existing recorded awards (including retired awards) and earned Prestige ranks remain visible as personal history under all team modes. Prestige remains hidden until earned. Show up to five recently recorded awards and link the existing full catalog; the dedicated achievement/Prestige overhaul remains RTUX-13.
- Aggregate lessons through the existing account authorization path; return counts, not submitted choices. Include retention only when Practice is enabled and lessons only when Lessons is enabled. Topic/lesson/review links respect current feature policy; direct destination routes continue to reauthorize. No shared cache, external service, new persistence or dependencies. Refresh on revisit, reload or foreground return; not a live cross-device subscription.
- Tests: no storage mutation, current bank counts and retired award preservation, account/team isolation, linked-device reads, no peer data in any competition mode, feature gates, no-store, account deletion, meaningful empty states, retry, mobile and desktop widths, and unchanged bottom-navigation destinations and labels. CI acceptance and independent review pending.

### RTUX-13 decision record — Achievements and Prestige

- Default Awards view is Overview on each visit. Show up to five latest recorded awards (including retired awards), with deterministic date/ID ordering, then at most three optional milestones. Full earned history is one tap away. Catalog is a secondary view, grouped by existing wings and collapsed by default; existing authored, live and retired catalog items remain reachable. Future modes remain identified as future content.
- Milestones are server-selected using authored definitions and current feature flags. Use actual measurable progress, not an invented forecast: first-round/first-practice starter goals and simple cumulative learning counters, at least 25% complete and no more than 25 units remaining (except eligible first-time goals). Deduplicate overlapping metric/category goals. Exclude speed, streaks, daily attendance, duel wins, rarity collection and compound hard-question thresholds. No deadline, penalty or public milestone comparison. An empty state is valid.
- The Overview and Earned views omit comparative counts and point totals. The existing competitive-mode comparison and points remain available only in the secondary Catalog; friendly/collaborative projection still removes peer counts server-side. Feature-disabled unearned live awards remain discoverable with an availability note. Existing earned records, rarity, points, thresholds, eligibility rules, notifications, leaderboards and claims are unchanged. Existing achievement-read lazy backfill behavior is retained; this PR does not introduce an award grant or migration.
- Prestige is optional. Clarify that the emblem represents completed question cycles, not professional seniority or demonstrated recall. Preserve hidden-until-earned collection, IDs, cycle progress, numerical ranks, emblems, equipped selections and claim semantics. No change to bottom navigation or storage.
- Regression coverage: deterministic milestone bounds, feature eligibility, data preservation and competition-mode projection; browser tests cover recent order, retired awards, optional milestones, full catalog access, empty/retry states, keyboard focus, narrow widths and mode visibility. CI and independent review pending.

#### RTUX-13-D — Prestige naming decision for Bryan

The current ladder uses employment/seniority titles (Intern, Junior, Associate, Engineer, Senior, Staff, Principal, Distinguished, Fellow, Legend, Hall of Fame). These names can be misread as professional qualifications, even though Prestige represents repeated completion of a question cycle and incorrect answers also count toward cycle coverage.

Recommended option: keep the existing numerical P1–P10+ rank and existing emblem art, and display **Prestige 1**, **Prestige 2**, ... **Prestige 10**, **Prestige 11**, etc. without job titles. This is the least disruptive and most accurate label. Alternative: retain the existing titles with the new explanatory copy. A third option is an authored, non-career-themed title ladder, but that introduces new names and requires a separate approval decision.

**No names were changed in this PR.** Bryan's explicit naming choice is required before altering displayed titles. A subsequent title-only change must not modify numerical ranks, IDs, progress, emblems, equipped choices, award conditions, thresholds or records. Related career-themed achievement titles remain untouched and can be reviewed separately if requested.

### RTUX-14 decision record — account and team administration

- Personal Account retains progress, own player ID, account deletion and grouped sign-in/security controls. Passkeys, device links, recovery rotation and individual/all-device sign-out retain the existing routes, confirmations, account deletion requirements and session semantics. Passkey read failures now offer retry; unsupported browsers explain fallback access. No new sign-in step, credential store or session policy.
- Team administration is a separate #/account/admin route, accessible from a freshly verified developer-only Account link. The route must obtain an authorized /api/teams response before rendering privileged controls. Team/invitation API routes explicitly require the server-derived developer grant; existing Accounts-level authorization and transaction checks remain in place. No reliance on owner aliases, query flags or local preferences. Revoke/deny clears the current privileged view, and a foreground revisit revalidates it when no sheet is open. Previously viewed/copied material and requests already authorized cannot be retroactively erased; no polling or new privilege delegation. Existing bearer-admin endpoints remain separate.
- Read-only team policy is available to ordinary members and developers through refreshed /api/auth/me: the current mode, comparative visibility implications and enabled/disabled learning features. Friendly anonymity limitations and participant-only optional duels are explicit. No other team or member data is fetched for ordinary Account. Policy is refreshed on entry/retry; not a live push subscription. No bottom-navigation changes or new costs.
- Existing organizer invitation E2E flow now exercises the separate route; added Worker tests for unauthenticated/ordinary/revoked access, CSRF and personal access, and browser coverage for current policy, mobile widths, direct-link denial and revocation. No test or visual thresholds relaxed. CI and independent review pending.

### RTUX-15 decision record — shared design system

- Consolidate the two competing root token blocks into one canonical effective RootTrainer palette. Preserve the legacy border distinction (#52705f versus #4f6a5f), current font stack, shadow and accent values. Keep compatibility aliases so existing component and emblem geometry remain intact; no broad theme rewrite. Shared radius, padding, focus and touch tokens replace repeated declarations where values are identical. Group shared lesson/reference entries and recall/personal panels while retaining context-specific spacing, dimensions, selected fills and card variations. Remove overwritten bottom navigation declarations. CSS stays inline to avoid introducing another asset request or changing cache behavior.
- Reuse existing native button variants and a shared view-button renderer for Leaderboards and Awards. Retain each view's established semantics and active styling; no new navigation destination or removal of existing roles. Existing focus and touch values are tokenized, not represented as a full accessibility audit (RTUX-16). Common icon registry preserves path geometry and viewBoxes, marks decorative icons aria-hidden/focusable=false, and keeps visible labels or explicit accessible names for navigation, copy and inspect actions. Topic artwork, Prestige emblems, emojis and QR graphics are unchanged.
- Common loading/status, error/alert, empty and retry markup is reused across main learning, score, account administration and session routes. Failures remain distinct from genuine empty data; retry remains user-initiated and route-guarded. Keep existing error messages and retry IDs where relevant. Context-specific feedback, input forms and progress announcements remain specialized. No automatic action, policy change or new network call. A small amount of intentional state markup normalization is included; strict screenshot comparisons are not regenerated or loosened.
- Tests: parse the complete browser script, assert single canonical root and effective palette/legacy border, and browser coverage of actual computed colors, accessible navigation/reference icons, selected views, loading/error/retry/empty distinctions and narrow widths. Existing strict browser and bundle CI unchanged; local full suite not executed. Independent review and CI acceptance remain pending. No new hosting services or dependencies.

### RTUX-16 decision record — accessibility preferences

- Haptic feedback is a device/browser preference, default on to preserve current behavior; independent of sound and OS reduced motion, no account identifier or API request. Toggle lives in Account > Accessibility preferences. Disabling cancels active vibration; all existing positive-duration vibration calls pass through the preference. Same-origin tabs receive preference updates, and blocked storage falls back to the current visit with an honest notice. Device/browser clearing resets the setting; no cross-device synchronization. Unsupported vibration APIs remain harmless.
- Dialogs focus the first visible enabled tabbable control (or the dialog), keep keyboard focus inside, handle Escape and restore the opener or main fallback. Route changes focus the meaningful heading after loading, without changing navigation. Scoped single-character answer shortcuts operate only in the question/answer region, and Enter on native interactive controls is never intercepted; subsequent questions restore context. Leaderboards use native buttons with roving tabindex, arrow/Home/End selection and labeled tabpanel; each selection preserves existing server revalidation and restores focus. Existing Award selected-button behavior retained.
- Convert authored fixed font sizes to rem where possible, including headings, code, buttons, labels and clamp bounds; preserve default 16px-root geometry where practical. Allow wrapping and scaled scroll clearance on small screens, preserve local code scrolling and browser zoom. Correct destructive-button contrast and test actual text/feedback/interaction palette pairs against WCAG AA ratios. Screen-reader semantics checked via accessible names, roles, pressed/selected state, dialogs, progress and announcements. Automated browser tests simulate 200% root text size; this is not certification or actual assistive-technology testing. Manual NVDA/VoiceOver/TalkBack and device zoom checks still required for acceptance.
- Respect OS reduced motion without overriding it: suppress celebration creation and combo motion, remove feedback/press animation under reduce, retain semantic feedback. Increase undersized small buttons, chips, room inputs and reference controls to at least 44 CSS px; test representative actionable targets across narrow and wide widths. Native inputs with a larger associated label remain native-size; inline text links are not all 44px. No change to scoring, sound, authentication or other policies; zero new services/dependencies.
- New unit tests exercise the actual haptic code with mocked device/storage, syntax and WCAG contrast calculations. Browser tests exercise preference persistence, keyboard routes, tab selection, modal focus and shortcut safety, mobile target bounds and 200% text reflow. Strict existing CI and snapshot thresholds unchanged; full local suite not executed. Independent review and acceptance verification pending.

### RTUX-17 decision record — voluntary duel participation

- Private account/team-scoped preference, default enabled to preserve existing participation. Turning it off prevents new challenges in either direction, including rematches, without cancelling existing invitations or completed records. Available in Account even if team Duels are disabled; linked devices read the same stored value. No public preference badge, roster filter, or decline reason. The generic unavailable response also covers cooldowns and unknown recipients; someone repeatedly probing a single target may still infer unavailability. Previously committed notifications cannot be recalled.
- One open duel per unordered pair, maximum ten outgoing challenges in a rolling 24-hour window, and 24-hour directional cooldown after a decline or unanswered expiration. Declining does not prevent the recipient from initiating a challenge of their own. Existing open invitations are grandfathered; no retroactive cancellation. Successful invitation commits atomically check both preferences and limits; directional pointers preserve new-pair guards beyond visible history. Account deletion clears preference, sender window and pair pointers. No new service, job or dependency.
- Decline from invitation list or detail in one tap without confirmation, explanation, loss, penalty or award mutation. Duplicate declines return the existing terminal state. Start, progress and terminal-state writes recheck current state to avoid stale writes reopening a declined invitation. Completed results and award rules retained. Existing in-progress round/session behavior remains governed by the existing round rules.
- Current authenticated membership directory in all three competition modes; client-supplied identities ignored. History and decline are participant-only and remain available even when new team duels are disabled. New challenges and new rounds remain feature-gated. No new public duel announcements, and declined/unfinished opponents' scores are not exposed by declining. Competitive aggregate achievement rankings still follow existing team policy; individual duel results and participation preferences are not published. Generic error and directory do not disclose a person's opt-out.
- Tests cover private preference persistence, linked sessions, CSRF, team/member isolation, one-open and cooldown guards, sender cap, idempotent declines, deletion, feature gates, mobile targets and failed-save UI. Full local suite not executed, CI and independent review required. RTUX-16 #86 has merged with both checks passing on d049644. RTUX-17 passed both checks on 2b63fde before integration. The merge resolution preserves both workstreams, including the 44px Decline rule and the 320px navigation correction. Integrated-head CI is required before merge.

### RTUX-18 decision record — secure offline learning

- Explicit opt-in through Account > Offline learning. A separate minimal public shell is available when normal navigation cannot reach the server. Service worker caches exactly three public shell assets (HTML and two scripts), never authenticated API responses, protected JS modules, personal pages, ranked content, scores, credentials, favorites or team records. Content pack is acquired only from a no-store authenticated endpoint with current per-feature authorization. Includes authored reference commands/recipes and unscored lessons only when authorized; private progress is not downloaded.
- Store packs in tab-scoped sessionStorage with a bounded size, session-bound identity and browser-wide localStorage invalidation epoch. A fresh tab has no pack; duplicated tabs may inherit session storage under browser rules and remain bound to the same epoch. Clear/invalidate on local sign-out attempt, logout-all, successful account deletion, explicit discard, sign-in, observed different identity/session or reduced learning permissions, explicit server denial, invalid data and clock rollback. Other tabs lose use of their copies when marker changes. No credentials are stored. The pack is plaintext browser storage, not a defense against someone with local device/developer-tools access; use only on a trusted device. Remote logout or team policy changes cannot be detected while disconnected; verify on entry, reconnect and foreground return. Content lease maximum 24 hours and no longer than session validity at issue. Clear learning content after expiry; minimal pending completion receipts can remain for up to seven days. Browser storage loss/closing the tab may discard checks. No claim of cryptographic DRM or immediate remote revocation while disconnected.
- Offline lessons permit reading and knowledge checks without scores, timers or leaderboard changes. Queue one correct completion per authored lesson with a SHA-256 content version; wrong answers provide local feedback only, no progress replay. Server revalidates actual session, account/team, existing lesson feature, signed grant scope, original issue time, bounded batch and current content version in account transaction; accepts only correct current-version checks. Existing lesson completion is monotonic, duplicate replay does not mutate progress, stale/invalid checks are explicitly rejected, and network failures retain pending checks for retry. No background writes from service worker; online workspace reconnect/foreground or manual retry triggers replay. Server rejects revoked sessions; pending work from a different login is not transferred. No new storage service, dependency, paid hosting or scoring changes.
- Unit/Worker tests cover feature-scoped download, session/account/team isolation, signed grants, replay and duplicate/stale conflicts, CSRF, expiry, local invalidation, blocked storage and syntax; browser tests exercise the real public service worker, downloaded reference/lesson use, offline navigation, queue, failed replay/retry, new-tab isolation, revocation and mobile widths. Strict prior tests and snapshots preserved. Actual device storage/remote-revocation limitations are documented. RTUX-17 #87 merged with both integrated checks passing; this PR includes that merge. Local full suite not executed; CI and independent review still required.

### Post-roadmap — Play priorities (requested by Bryan)

Order: private Your learning summary first; Quick Reference; Daily Challenge; Team Progress (Leaderboards in ranking-enabled modes); any active-round/topic suggestion; Achievements; Explore topics; earned Prestige controls if eligible; Optional practice (Practice your misses and Knowledge review); Duels last. Restore meaningful emoji accents (📚 rounds, 🔥 streak, ⚡ points, 🎯 accuracy/missed practice, 🖥️ reference, ☀️ daily, 👥 team, 🏆 rankings, 🏅 achievements, 🧠 review, ⚔️ duels) with text labels and decorative aria-hidden spans. Both review tools are secondary voluntary actions. Preserve one daily resume link, one missed-practice action when misses exist, team feature gates, topic search/layout, earned records, scoring and navigation. Knowledge review revisits previously answered questions on a spaced schedule; incorrect/uncertain answers can be practiced immediately via Practice your misses. Clarify the review explanation without changing retention intervals, eligibility, or progress. Tests assert actual visual order and 44px touch targets at supported widths, preserve explicit-start and resume checks. Intentional Home layout change requires review and replacement of only the 12 affected Home PNGs from matching Linux CI; team-page snapshots and strict 0.005 threshold unchanged. Local full suite not executed. Candidate and strict focused comparison passed in [maintenance run 47609673953](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47609673953): six candidate tests and twelve strict team-mode tests passed. Reviewed all twelve replacement Home images from artifact 15970483644 at 320, 390, 768 and 1280 CSS px across all three modes; only the Home baselines were changed in ebf9c34. No team baseline changes or tolerance relaxation. The isolated maintenance workflow is not included in the PR. Final integrated strict CI and independent review remain pending.
