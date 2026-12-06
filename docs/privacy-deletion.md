# RTPRIV-08B — reliable account deletion (review required)

Stacked on RTPRIV-08A (#104). No deployment or production deletion/migration. Deletion is an explicit, irreversible account request confirmed with display name; existing export remains available before deletion.

## Lifecycle and acknowledgment

1. In the account object, persist a minimal identity tombstone and a pending job keyed by team and player ID in a transaction, before revoking credentials. A marker blocks recovery, session issuance and token-authenticated operations even if later cleanup fails.
2. In a transaction, revoke sessions, links, recovery and passkeys, remove membership and personal account records, delete owned playbooks, redact invitation join labels and revoke known invitations issued by the deleted developer. Advance the job to team phase only after commit.
3. In the team object, record a tombstone before removing personal keys, abandoned rounds, recall state and reports. Historical daily and duel scores remain under Former player with stable identifiers; retain necessary shared results but strip the deleted player's duel answer-order and private play detail. Bounded 64-row scans checkpoint progress, at most 12 pages per invocation. Repeat safely after failures.
4. Only acknowledge completed active-store cleanup when team cleanup returns explicit completion and the account job acknowledgment succeeds. A 202 response means accepted/pending, not completed. Sign-in cookie expires for both results. The browser clears its account-specific reference-copy preference and invalidates local offline data and round pointer on an acknowledged request.

Durable Object dispatch uses the runtime's blockConcurrencyWhile to prevent local interleaving with deletion; no cross-object calls inside the gate. This is a consequential synchronization change: verify runtime behavior, latency and concurrency under real workerd before merge. A long operation can hit the gate's time limit; bounded team pages reduce this risk, but the account invitation transaction may need further bounding for very large installations.

## Operator reconciliation

Use the existing bearer-protected administrator interface (not a browser session). List pending deletion jobs for the specified team using GET /api/admin/deletions?team=TEAM. POST the original player ID to the existing member removal endpoint for that team to continue or retry. Wrong-team requests fail closed. Repeat pending jobs until complete; the list is capped at 100 pending jobs and indicates when more may exist. No cron, paid service or automatic background retry is added. Owner must establish and follow a routine for reviewing pending jobs, including after ambiguous network failures. Keep actual account identifiers and diagnostics private.

## Scope and limitations

This does not establish total erasure or legal compliance. Minimal tombstones remain in both active objects to reject delayed writes and identity reuse. Historical daily/duel results can remain linkable and are not anonymous. Existing provider recovery copies and disconnected devices are not remotely erased. Older preexisting deletion residue and invitation records outside current indexes require a separate audited cleanup; do not attempt an unreviewed migration. Account cleanup, including invitation scans, must be verified with realistic volume. Retention and restoration of tombstones, backup reconciliation, automatic retry strategy if needed, and retention of shared history remain RTPRIV-09 decisions. Pending monster/relic/audio stack must be reconciled when it reaches main.

## Verification gates

Run npm test, browser suite and bundle validation. New memory-fixture tests cover team failure, pending status, replay, stale authentication, wrong-team authorization, peer preservation, report removal, orphan round cleanup and multi-page completion. Existing security assertion now allows the minimal deletion tombstone. Additional required real-runtime checks: simultaneous quiz/duel/lesson writes during deletion, lost response after each object commits, account-transaction rollback, Worker restart between checkpoints, large invitation indexes, request latency under concurrent use, mobile storage cleanup and restoration reconciliation. No claim of execution or approval is made here. No merge or deployment by this PR.
