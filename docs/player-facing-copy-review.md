# Player-facing legal copy cleanup

Scope: independent main-based UI copy PR; no change to permissions, privacy projections, tracking, team modes, Terms activation, retention, sign-in, or deployment. Reconcile overlapping copy changes with the pending legal/feature stack when those branches reach main.

## Copy placement

- Team Progress: short cooperative invitation; weekly encounter and personal totals retain useful gameplay context. No repeated workplace disclaimer.
- Home: concise private label, straightforward daily challenge description, topic-ring explanation.
- Achievements and My progress: encouraging, learning-focused copy.
- Friendly rankings: keep practical visibility and minimum-cohort explanation, including recognition risk.
- Sign-in: nickname guidance; Legal & Privacy remains accessible.
- Account: retain detailed mode-specific visibility settings and privacy tools, including deletion/export instructions; remove duplicate workplace disclaimer.
- Legal & Privacy: retain voluntary participation and restrictions on use for employee evaluation, add mode-specific visibility details. This is an overview, not final approved policy.
- Keep contextual warnings about sensitive information, command execution, user-authored Playbooks, credentials, account deletion and privacy-sensitive admin changes.

Future UI review: formal legal disclosures belong in legal pages and approved acceptance flows; actionable visibility information belongs at relevant settings and decisions. Gameplay copy should describe the activity, not recite policies. This is a UX decision, not a legal finding about legally mandated placement; final counsel review remains required.

## Verification

Updated team-mode browser assertions and added legal-copy regression coverage. Existing screenshot baselines and tolerance remain intact. Visual tests collect all mismatches with soft assertions (mismatches still fail CI), allowing intentional copy changes at all widths to be reviewed in one run. Actual browser-generated candidate images need independent visual review and committed baseline updates before merge. The author could not clone the repository in the local runtime; no local tests or screenshot generation performed. Do not regenerate baselines blindly or claim tests passed. No merge/deploy.
