# RootTrainer UI/UX development burndown (RTUX)

Source of truth for implementation handoffs. Original source audit: e9501b8, not a live usability study. Recheck main, open PRs and deployment before each workstream. Work sequentially; keep changes small and independently reviewable. Never merge or deploy without Bryan's authorization.

## Operating constraints

Zero-cost hosting; mobile-first charcoal/terminal-green; voluntary learning, private individual progress, Bryan as sole authorized Developer and Organizer; preserve accounts, scores, achievements and Prestige; spelling: practice. No unnecessary dependencies or requests. Claude independently reviews significant changes. Record executed commands and their results, never infer a pass. Track deployment independently of merge.

## Status snapshot — 2026-12-05

- Main inspected: `d5d3f6489f12a6457c9cc07db9274938f32cd522` (PR #66 merged). PR [#65](https://github.com/bcassidy-syseng/roottrainer/pull/65) merged; its [production workflow](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47582024566) succeeded. Direct live health check unavailable in this session; workflow is evidence, not a fresh device test.
- PR #66 head `ac550677a7bef9da841bc55c74342b332627f8d9` passed Tests, Reviewdog workflow lint and [Browser and bundle verification](https://github.com/bcassidy-syseng/roottrainer/actions/runs/47583073279): 168 Node tests and 18 browser tests passed; dry-run Worker bundle 1119.97 KiB / gzip 216.18 KiB. New branch CI pending; local clone remains unavailable. GitHub review list for #66 is empty; independent review not verified.
- Open PRs inspected: #64, #60, #58, #57, #56, #51, #43, #39, #38, #37, #15. #65 already incorporates #64's placement change; do not duplicate or close #64 without review.
- Existing coverage: e2e/game.spec.js (account, passkeys, quiz resume, topic and leaderboard layouts, reference, lessons, policy settings); test/competition.test.js (real Worker policy, projections, aggregate threshold); browser.yml and deploy.yml already run Playwright and bundle checks. New tests target missing player-view matrix and visual candidate workflow.
- Completed tasks: **0/72** (completion requires verified acceptance and review). Active: RTUX-01. Remaining workstreams: 17. No RTUX changes deployed.

Status key: TODO = not started; REVIEW = implementation proposed, awaiting CI/independent review; PARTIAL = acceptance not yet fully satisfied; DONE = verified and reviewed. Deployment is separate. Each row is an acceptance criterion, not merely a coding activity.

## PR and verification ledger

| Workstream | PR | Executed verification | Independent review | Deployment |
|---|---|---|---|---|
| RTUX-01 | [PR #66](https://github.com/bcassidy-syseng/roottrainer/pull/66) (merged) | 168 Node tests, 18 browser tests, dry-run bundle, workflow lint passed on PR head | No recorded Claude review; screenshot review found defects | Not deployed (last successful deploy e9501b8) |
| RTUX-01B | [Visual defect remediation](https://github.com/bcassidy-syseng/roottrainer/tree/rtux/01b-visual-defect-remediation) | Prior artifact inspected; remediation CI pending | Claude review and fresh screenshot approval required | Not deployed |
| RTUX-02–18 | — | Not run | Pending | Not deployed |

Update ledger with actual PR URL, head SHA, exact commands, CI run links, outcomes, reviewer findings, merge SHA and production workflow when known. For unfinished rows add a follow-up PR rather than declaring DONE. All TODO workstreams inherit no PR, no verified tests, review pending, not deployed.

## Phase 1 — Stability and team culture (P0)

### RTUX-01 — Regression testing

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-01-A | Deterministic browser fixtures: fixed synthetic responses and no production credentials or state. | REVIEW |
| RTUX-01-B | Visual regression: capture candidates, independently review and commit baselines, enforce comparisons in CI. | PARTIAL |
| RTUX-01-C | Responsive matrix: verify 320, 360, 390, 412, 768, 1024 and 1280 CSS px; no clipping or invalid navigation targets. | REVIEW |
| RTUX-01-D | All competition modes: player-facing Home, team view and direct links plus real API policy coverage. | REVIEW |

### RTUX-02 — Application reliability

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-02-A | Stale responses cannot overwrite a newer route or account; test delayed successes and errors. | TODO |
| RTUX-02-B | Connection loss has actionable retry and keeps the active view and local work. | TODO |
| RTUX-02-C | Reload/interruption resumes the same round, question and committed answer without duplicate scoring. | TODO |
| RTUX-02-D | Expired sessions and transport failures have distinguishable UI and recovery. | TODO |

### RTUX-03 — Healthy team culture

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-03-A | Collaborative terminology and stats support private, voluntary learning. | TODO |
| RTUX-03-B | Remove avoidable competitive emphasis without removing personal scores. | TODO |
| RTUX-03-C | Review small-team aggregate and repeated-observation inference; document and test mitigations. | TODO |
| RTUX-03-D | Verify policy in all player views, deep links and APIs, including mode changes. | TODO |

## Phase 2 — Core learning experience (P1)

### RTUX-04 — Home page improvements

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-04-A | Reduce visual clutter at 320px without removing core access. | TODO |
| RTUX-04-B | Show at most one relevant private next-step recommendation. | TODO |
| RTUX-04-C | Prioritize an open round or missed questions over generic prompts. | TODO |
| RTUX-04-D | Quick Reference and Daily Challenge remain directly accessible. | TODO |

### RTUX-05 — Topic browsing

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-05-A | Offer an optional compact list without losing the existing view. | TODO |
| RTUX-05-B | Search topics locally by label and useful synonyms. | TODO |
| RTUX-05-C | Group related subjects with understandable labels. | TODO |
| RTUX-05-D | Coming-soon topics take less space and are clearly distinguished. | TODO |

### RTUX-06 — Dedicated topic hubs

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-06-A | Dedicated routable topic views replace overloaded sheets. | TODO |
| RTUX-06-B | Lessons, practice and challenges have clear voluntary entry points. | TODO |
| RTUX-06-C | Relevant reference commands link into Quick Reference. | TODO |
| RTUX-06-D | Personal topic coverage and progression remain private and accurate. | TODO |

### RTUX-07 — Persistent lesson progression

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-07-A | Save completed lessons per authenticated account; preserve all other progression. | TODO |
| RTUX-07-B | Synchronize across devices with account isolation and tested conflicts. | TODO |
| RTUX-07-C | Resume unfinished lessons after reload and on other devices. | TODO |
| RTUX-07-D | All lessons remain freely navigable without mandatory gates. | TODO |

### RTUX-08 — Question interface

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-08-A | Confidence and uncertainty choices are clear and nonpunitive. | TODO |
| RTUX-08-B | Show difficulty and version where applicable without inventing metadata. | TODO |
| RTUX-08-C | Long questions and code remain legible and scroll locally. | TODO |
| RTUX-08-D | Compare inline and fixed feedback; document choice and mobile checks. | TODO |

### RTUX-09 — Results and review

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-09-A | Learning outcomes lead; personal score remains available. | TODO |
| RTUX-09-B | Recommend targeted practice from missed or uncertain items. | TODO |
| RTUX-09-C | Preserve original code and version in review snapshots. | TODO |
| RTUX-09-D | Filter incorrect and uncertain answers separately. | TODO |

### RTUX-10 — Knowledge retention

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-10-A | Design private, testable spaced-review scheduling. | TODO |
| RTUX-10-B | Track recall separately from exposure with clear definitions. | TODO |
| RTUX-10-C | Provide voluntary private review queue and resumption. | TODO |
| RTUX-10-D | Mastery and Prestige remain distinct; preserve existing earned progress. | TODO |

## Phase 3 — Cohesion and personalization (P2)

### RTUX-11 — Quick Reference

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-11-A | Personal favorites persist within account scope. | TODO |
| RTUX-11-B | Search synonyms and task intent without extra network calls. | TODO |
| RTUX-11-C | Ordered troubleshooting recipes preserve safety and sequencing. | TODO |
| RTUX-11-D | Reference entries link to relevant lessons and topics. | TODO |

### RTUX-12 — Personal progress dashboard

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-12-A | Consolidate private learning stats with meaningful labels. | TODO |
| RTUX-12-B | Show earned achievements and Prestige without changing records. | TODO |
| RTUX-12-C | Respect current team-policy visibility everywhere. | TODO |
| RTUX-12-D | Obtain Bryan's approval before changing bottom navigation. | TODO |

### RTUX-13 — Achievements and Prestige

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-13-A | Prioritize recently earned awards. | TODO |
| RTUX-13-B | Show attainable milestones without pressure. | TODO |
| RTUX-13-C | Complete catalog remains reachable but secondary. | TODO |
| RTUX-13-D | Review seniority-based names with Bryan; preserve underlying rank and records. | TODO |

### RTUX-14 — Account and team administration

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-14-A | Separate personal settings from administrative actions. | TODO |
| RTUX-14-B | Consolidate security and session controls without weakening authorization. | TODO |
| RTUX-14-C | Developer-only admin area is server-authorized and inaccessible to other roles. | TODO |
| RTUX-14-D | Team policy is discoverable and its implications understandable. | TODO |

### RTUX-15 — Shared design system

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-15-A | Consolidate overlapping CSS and tokens without visual drift. | TODO |
| RTUX-15-B | Standardize button, card and tab states. | TODO |
| RTUX-15-C | Standardize navigation and utility icons with accessible labels. | TODO |
| RTUX-15-D | Unify loading, empty and error states with meaningful recovery. | TODO |

### RTUX-16 — Accessibility preferences

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-16-A | Independent haptic preference persists and is respected. | TODO |
| RTUX-16-B | Keyboard flows and focus restoration verified. | TODO |
| RTUX-16-C | Text scaling, contrast and screen reader behavior audited and tested. | TODO |
| RTUX-16-D | Reduced motion and 44px mobile touch targets verified. | TODO |

### RTUX-17 — Duel participation controls

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-17-A | Private opt-out prevents incoming challenges at the API. | TODO |
| RTUX-17-B | Limit repeated unwanted challenges without punishing declines. | TODO |
| RTUX-17-C | Decline is frictionless and voluntary. | TODO |
| RTUX-17-D | Verify participant privacy and team-policy enforcement. | TODO |

## Phase 4 — Offline capabilities (P3)

### RTUX-18 — Secure offline learning

| Task | Acceptance criterion | Status |
|---|---|---|
| RTUX-18-A | Cache only authorized reference content; no cross-account leaks. | TODO |
| RTUX-18-B | Previously authorized lessons are usable offline. | TODO |
| RTUX-18-C | Reconnection sync is idempotent and resolves conflicts safely. | TODO |
| RTUX-18-D | Account isolation, logout invalidation and stale cache behavior tested. | TODO |

## Current handoff — RTUX-01

The first PR added fixed synthetic player fixtures, mode rendering checks, mobile/desktop layout checks, visual candidates and comparison hooks. It is merged and CI passed, but review of all 24 candidate files from artifact 15958314699 found raw CSS text after the app, Friendly mode's unused grid columns, and clipped Collaborative statistic headings on narrow screens. These are real rendering defects despite passing CI. Do not accept those PNGs as baselines. RTUX-01B proposes scoped CSS corrections and new assertions targeting those defects; regenerate candidates and obtain independent approval before committing baseline PNGs. RTUX-01-C remains in review until the corrected responsive tests pass. Real policy authorization remains in the existing Worker integration suite. The first PR did not alter production code; this remediation changes only presentation and tests, not player data, permissions or scoring. The image baseline acceptance gate is unfinished until independently reviewed PNGs are committed and strict comparison enabled. Do not advance to RTUX-02 until CI, reviewer feedback and visual baseline follow-up are resolved.

### Visual review procedure

Run in the existing pinned Playwright Chromium + Ubuntu 24.04 CI environment. Browser CI publishes candidate screenshots for both success and failure (3-day retention). Review the 24 images: three modes, two surfaces, four capture widths. Existing snapshots, if present, are compared with a 0.5% differing-pixel tolerance. Missing baselines are logged, not claimed as a pass. For each approved image use the baseline path logged by its test (the Playwright snapshot path includes project/platform). After reviewing a fresh successful run, use `node scripts/import-visual-baselines.mjs <extracted-artifact-directory> --approved` from the repository root to copy the exact 24 original PNGs to the logged snapshot locations (Ubuntu/Linux only). It rejects incomplete sets, invalid PNG headers/widths and existing target files. Review the resulting Git diff, commit the reviewed PNGs in a follow-up PR, and set RT_REQUIRE_VISUAL_BASELINES=1 in browser and deployment test steps once all are committed. Never blindly update screenshots to make a failure pass. Keep candidates free of real player data. See PR/CI for evidence.

Local verification (with the existing browser workflow's local-only .dev.vars setup): npm ci; npm test; npm run check:bundle; npx playwright install chromium; npm run test:browser. To require approved snapshots: RT_REQUIRE_VISUAL_BASELINES=1 npm run test:browser -- e2e/team-modes.spec.js. Use a fresh local Worker state for existing game specs as documented in CI; no production access. Record actual execution separately.

### Deferred audit notes

Session-only lesson completion (07); review code retention (09); stale async views and offline authentication confusion (02/18); service worker fallback-only (18); competitive emphasis and inference risks (03); seniority-like Prestige titles (13); account responsibilities (14); overlapping CSS (15); audio currently no-op (review in 16; do not add sound without approval).
