# RTPRIV-10 — Intellectual property and content provenance

Baseline: stacked #107 at 20fd15bf0e0f9e3098c8b3b9165fc8f7e6f0e7d4; not a license opinion, legal clearance, or assertion of ownership. The feature stack containing #96/#100/#101 is not in this baseline. Public repository availability does not establish an open-source license. No new project-wide license is selected here.

## Executed inventory (retrieved repository files)

- 12 curated JSON banks, 1,306 records. Every record had an HTTPS-form source string; this is syntax only, not verification of every link, technical fact, originality or permission.
- 6 public icon assets, 24 synthetic visual-regression PNGs; no bundled font files in this baseline. The UI uses system/browser fonts. Confirm icon authorship and any emoji/platform font use before redistributing artwork independently.
- Lockfile v3, 95 non-root package entries, all with license metadata. MIT 52, Apache-2.0 23, MIT OR Apache-2.0 3, LGPL-3.0-or-later 10, Apache-2.0 AND LGPL-3.0-or-later AND MIT 1, Apache-2.0 AND LGPL-3.0-or-later 3, CC0-1.0 1, ISC 1, 0BSD 1. Counts include platform-specific optional packages, not necessarily installed or shipped packages. LGPL entries are sharp/libvips platform packages. Direct dev dependencies are Wrangler and Playwright. Do not assume dev dependency status eliminates distribution obligations; inspect the actual Worker bundle, artifacts and any distributed source/binaries. Lockfile metadata is not a substitute for actual package LICENSE/NOTICE files or an advisory scan.
- No top-level license or third-party notices file found in baseline tree. No authority to grant a new license is inferred.

## Provenance and review priorities

| Family | Evidence | Required review |
|---|---|---|
| Question banks and explanations | Source-linked structured authored material; historical waves and independent review process | Rights review per bank and flagged record; distinguish facts/commands from protected expression, examples, diagrams, translations and substantial extracts. Avoid copying proprietary exam prompts, answer banks, course slides or manuals. |
| ITIL 4 | 50 records; 15 source references hosted on igen.nl, 34 on www.itsmf.co.uk, one on s3.amazonaws.com; docs/itil-initial-release.md describes glossary references and original scenarios | Highest priority: review all 50 prompts/answers/explanations against authorized source material, especially glossary wording; replace unofficial mirror citations with rights-holder links where possible. Confirm trademark use and whether product/content licensing is needed with PeopleCert/counsel. No official/accredited claim, logo or exam dump. |
| Linux, networking, Ansible | Sources include Ubuntu and upstream man pages, GNU, IETF/RFC Editor, Ansible documentation, OWASP, SRE and vendor documentation | Licenses differ by document and version; link and paraphrase factual concepts independently. Determine exact notice and license obligations for actual excerpts. No blanket claim that every linked source is freely reusable. |
| Lessons, Quick Reference, built-in Playbooks | Authored instructional material and command examples | Review copied snippets/illustrations individually, check source and license terms, remove employer/customer secrets, record content author/reviewer and supporting source. |
| User-authored Playbooks/reports | Private or team-scoped content | User retains rights they hold; final Terms must specify limited hosting/display permission. Do not grant platform-wide resale or training rights. Establish rights complaint and removal process. |
| QR encoder | public/qr.js identifies Nayuki's MIT implementation as reference | Preserve full upstream MIT notice and confirm exact derivation/revision. Public notice added as conservative attribution, not evidence of ownership of the app. |
| Branding/icons | Repository icon family; no root license | Owner confirms authorship, source files, license and clearance of RootTrainer name/logo in relevant markets. No trademark search/clearance completed here. |
| Visual test baselines | 24 committed screenshot fixtures | Verify synthetic accounts and absence of real personal data and unlicensed embedded artwork. Not public application assets. |
| Pending monster/relic art | #100 describes original 11-character artwork, 11 WebP assets and original dialogue; #96 and other stacked branches introduce relics/intrusions | Record creation tool, dates, prompts or original files privately, reference rights and any human edits, generation terms applicable at creation. Review similarity, brand names, costumes, sprites, fonts and external references; do not claim exclusive copyright over AI-generated elements. |
| Pending retro audio | #101 documents 44 original synthesized cue identities/50 variations, no samples or existing melodies | Check source, generation method, no copied samples or melodies, title/brand references, and actual binary artifacts. Do not claim affiliation with Nintendo/Game Boy or specific games. |
| Dependencies and CI | 95 lockfile entries with metadata; pinned direct dev tools | Reconcile actual distributable artifacts, license notices, source obligations where applicable, direct/transitive dependencies and Actions; track new dependency review. |

Review references (not licenses for RootTrainer):
- Nayuki upstream: https://www.nayuki.io/page/qr-code-generator-library and https://github.com/nayuki/QR-Code-generator/blob/master/typescript-javascript/qrcodegen.ts
- PeopleCert acknowledgements: https://www.peoplecert.org/acknowledgements
- PeopleCert licensing: https://www.peoplecert.org/Organizations/Services/third-party-product-licensing-service
- Ansible documentation repository: https://github.com/ansible/ansible-documentation

## Changes and release gates

Public Credits and sources page linked from Legal & Privacy; explicit independent learning and ITIL trademark acknowledgment, third-party QR notice and private contact guidance. This does not grant permission to use marks or reproduce source material. Owner must provide a monitored rights/contact route before final policy release; do not direct users to post private reports publicly.

Machine-readable docs/content-provenance.json records current bank counts, public media and known pending assets, with unapproved rights-review states. npm run check:provenance checks structural consistency, HTTPS source syntax, newly added public media registration, dependency metadata counts and the QR notice. npm run check:rights-release additionally rejects unapproved bank/media/dependency states. Strict check is intentionally not wired to deployment yet, because approvals are incomplete. It is not a complete release gate; RTPRIV-15 must enforce the complete owner-reviewed record, including lessons, code, user content, branding and all merged feature assets. No fabricated approval dates or legal status.

For each new asset/content batch, record origin, source/author/tool, creation date if known, license/permission evidence, modifications, intended distribution, reviewer and disposition. Keep prompts, contracts, personal data and proprietary evidence private. Replace, remove or withhold unclear material rather than assume a public URL or AI output grants rights. Review updates whenever counts or dependency metadata change; check actual package version/licenses, not just inventory totals.

## Verification

The source/lockfile/tree counts above were calculated from retrieved files. No local npm test, check:provenance, check:rights-release, browser or bundle run was executed. Claude should run all, verify new links in signed-out and signed-in mobile flows, confirm release check fails as intended until approved, and inspect the feature-stack delta. No content removed, no gameplay/auth changes, no new runtime data collection, no paid tools, no merge or deployment.
