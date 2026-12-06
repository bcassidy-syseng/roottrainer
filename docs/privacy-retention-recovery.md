# RTPRIV-09 — retention, maintenance and recovery safeguards

Stacked on #105. This is a reviewable engineering proposal, not an approved retention policy or a completed backup restore. No production data was accessed, no migration was executed, and the Workers Free plan remains unchanged.

## Retention schedule and approval boundary

| Data | Existing logical lifetime / current policy | Proposed treatment |
|---|---|---|
| Sessions | 30 days sliding | Remove expired rows and matching account index entries on bounded maintenance passes |
| Device links and passkey challenges | 5 minutes | Remove expired rows; clear matching account link pointer |
| Security counters | Existing endpoint-specific window | Remove after recorded expiry; never delete an unexpired counter |
| Invitation records | Previously pruned approximately 30 days after expiry, when new invitations were issued | Apply same existing interval through maintenance, including matching invitation index; verify business/legal need |
| Account, achievements, Prestige, lessons, favorites, Playbooks, recall | Account lifetime; no universal time-based expiration | Keep progress; owner/counsel to decide inactivity notification and any inactive-account retention |
| Question reports | Until moderation/deletion; no universal time limit | Candidate 90 days after resolution, pending approval and schema support |
| Daily and duel history | No universal time limit; former-player results retained | Candidate 12 months for detailed history; evaluate effect on records, ranks and exports before approval |
| Offline pack | Up to 24-hour lease; bounded 7-day sync window | Existing browser expiration; no remote erasure promise |
| Encounter/relic/monster data | Existing feature-specific caps and storage; pending stack must be reconciled | Do not prune unreconciled feature data |
| Deletion tombstones | Required to prevent delayed writes and restore resurrection | Retain pending approval of secure reconciliation and minimum retention; do not automatically remove |
| Provider recovery | SQLite Durable Object point-in-time recovery capability for preceding 30 days | Verify provider configuration and backup access; no promise of instant backup erasure |

Only existing short-lived security expiries and the established invitation pruning interval are implemented. No new learning-history TTL, automatic inactivity deletion or production purge of historical records. Candidate periods are recommendations requiring explicit review, not published commitments.

## Maintenance design

Account-scoped sweep persists date, per-prefix cursor and completion state. Up to 64 rows per prefix per invocation. Continue unfinished scans across midnight rather than starving keys beyond a first-page cap. Known numeric expiries only; unexpected records are not blindly deleted. Clean secondary indexes for expired sessions, links and invitations. A read-only preview reports first-page eligibility counts without revealing row data or changing storage.

After successful authenticated GET /api/auth/me, the Worker can use its execution context to attempt maintenance. The account object claims at most one automatic batch per 15 minutes globally; each batch advances the expiry pass and at most one pending deletion job. A persisted cursor rotates among pending jobs so an interrupted or failing job need not starve others. The request remains independent of the opportunistic task. No cron, queue, paid API or new hosting service. No guarantee of cleanup when no authenticated traffic arrives; retain a manual operator procedure and monitor pending jobs. An interrupted attempt can resume from persisted state. Cloudflare waitUntil is bounded; this design does not depend on an unbounded background task.

Bearer-only admin endpoints (existing team query is required, but maintenance preview/run are global account-store operations):
- GET /api/admin/maintenance/preview?team=TEAM — read-only first-page sample counts, not a comprehensive dry-run inventory.
- POST /api/admin/maintenance/run?team=TEAM with an empty JSON object — one bounded maintenance batch, bypasses time throttle.
- GET /api/admin/deletions?team=TEAM — pending jobs for team; existing member removal endpoint can retry.

Budget: measure row reads/writes, CPU, duration and concurrent latency on synthetic fixtures and review actual free-tier consumption before enabling production. Limit manual operations; do not enable paid billing to compensate. Existing sign-in sweep also uses the bounded cursor. Verify no worker reset or auth latency regression in workerd.

## Restore reconciliation runbook

Cloudflare SQLite PITR restores the entire object, including tombstones, to an earlier point. A tombstone in the same restored object is therefore not sufficient evidence of deletion. Never assume point-in-time recovery preserves requests made after that point.

1. Owner-only: set ROOTTRAINER_RECOVERY_HOLD=1 in the Worker environment and deploy the reviewed hold configuration. Confirm normal sign-in, protected assets, account reads and all gameplay/ordinary admin APIs reject access; public static legal page and health remain available. Quiesce in-flight requests and verify maintenance has stopped before capturing records or restoring. Cached/disconnected copies cannot be revoked by this flag.
2. Before restoration, export each affected team's deletion ledger via bearer-only GET /api/admin/recovery/ledger?team=TEAM. Follow nextCursor until null, including pages with zero matching entries. Save minimal ID/team/requested records in a secure encrypted owner-controlled offline location separate from the object being restored. Capture all affected teams, including disabled teams; record source, time, completeness and integrity. The ledger is personal data: restrict access, never commit it, never send it through public issues. If the current store is already lost, use a separately maintained verified ledger; if no reliable complete ledger exists, keep the service closed and investigate. This PR does not create or maintain an independent external backup automatically.
3. Follow the provider's approved restore process in an isolated environment first. Actual PITR is not supported in local development and no live restore is authorized by this PR. Coordinate account/team restore points, credentials and provider access; a restore may bring back sessions, revoked invitations or stale role grants.
4. While hold is active, replay each ledger entry via POST /api/admin/recovery/reconcile?team=TEAM with id and requested timestamp. The account side stages or recreates its deletion job, and the team side resets the cleanup checkpoint before re-scanning, even if its previous marker said complete. The job records that reset is still required until acknowledged. Retry pending work through normal member removal or maintenance under the hold. Never accept a completed response unless both stores confirm; avoid starting reconciliation again after a pending response except when explicitly restarting the scan.
5. Reconcile all other security-sensitive changes after restore, including revoked credentials, role grants, invitations and disabled teams; deliberately rotate/invalidate restored sessions as needed using a separately reviewed procedure. Check all pending deletions have completed, sample account/team stores, and confirm deleted accounts cannot authenticate or recreate progress. Verify that data for other players is intact.
6. Owner and independent reviewer sign off the complete ledger reconciliation and security checks before setting the hold to 0/removing it and redeploying. No automated reopen; if uncertain, remain closed. Keep the minimum necessary independent ledger under an approved retention/access policy.

Provider references:
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ — PITR, 30-day capability and local limitations.
- https://developers.cloudflare.com/durable-objects/platform/limits/ — resource limits.
- https://developers.cloudflare.com/workers/platform/limits/ — waitUntil execution boundary.

## Review gates

Run npm test, browser and bundle validation. New synthetic tests exercise first-page dry run, persisted cursor, expiry boundaries, preserved progress, authenticated opportunistic retry, durable throttle, recovery hold and simulated resurrection. Add real-runtime tests for interruption between reset and acknowledgment, concurrent owner retry, pagination under load, clock skew, large indexes, restored role/session revocation and hold deployment. Confirm existing #104/#105 behavior and reconcile pending feature stack. Actual provider restore drill, independent ledger operation, final legal retention approvals and measured production budget remain outstanding. No local tests executed by this PR author; no compliance claim, merge or deployment.
