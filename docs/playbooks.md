# Playbooks

Approved navigation change: replace Account in the bottom dock with Playbooks; keep Account in header initials. Move seven built-in recipes into Playbooks and provide a Quick Reference link. Existing Favorites remain unchanged. The existing Quick Reference team feature gate controls Playbooks; no new service.

Players can create private (owner-only) or public (authenticated current team) playbooks, add/reorder/remove built-in command, custom command and note-only steps, copy a built-in or shared playbook into their own private record, edit, unpublish or delete their own. Public records are labeled player-authored and unverified; author name is shared by explicit publish action. Nothing is executed. Do not save credentials or sensitive environment details. Public is not internet-wide.

Account Durable Object stores one bounded record per playbook, with owner and public team indexes. Max 20 per account, 100 public per team, 12 steps; field and UTF-8 size limits. Fresh authenticated session and reference feature checked in transaction; owner-only writes, revision conflict checks, no cross-team reads, no client-supplied owner/team. Unpublish/delete removes public index and direct access. Account removal deletes original playbooks; already copied material cannot be recalled. Built-in steps use canonical command and caution data. Custom commands are plain text, escaped, never executed. Custom commands in steps are supported; standalone personal Quick Reference commands are not part of this PR. Offline built-in content is renamed on screen; player-authored playbooks are online-only.

## Verification

New Worker and browser tests cover permissions, validation, navigation, creation and editing. All 24 Home/team snapshots are impacted by the dock change and require scoped review and refresh. CI pending. No merge or deployment.
