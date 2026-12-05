# RootTrainer

Standalone, voluntary technical trivia at **roottrainer.app**. Uses Cloudflare Workers Free, static assets and SQLite Durable Objects. No Nexus accounts, Discord, employer credentials, external AI or production infrastructure. Four inherited question banks plus Networking & DNS and two synthetic technical labs. Source-linked new questions require independent review before merge.

## Local development

Node 22. Run `npm install`, `npm test`. Create an untracked .dev.vars file with ROOTTRAINER_INVITES={"test-team":"your-local-secret-at-least-16-chars"} and a private local TRIVIA_ADMIN_KEY of at least 32 characters; then `npm run dev`. For the browser suite use the local fixture codes and local-only admin key from e2e/game.spec.js and .github/workflows/browser.yml, `npx playwright install chromium` and `npm run test:browser` with no other local server running. `npm run check:bundle` validates the Worker bundle without deploying.

## Production: owner-only checklist

1. Review and merge stacked PRs from foundation to release, retargeting the next PR to main if needed. No code has been deployed by these PRs.
2. Confirm roottrainer.app is an active Cloudflare zone in your account; remove conflicting DNS records only after checking what they serve. Keep the Workers **Free** plan, with no paid add-ons. Limits are shared across the account; monitor usage. No cron triggers.
3. Create GitHub environment production with restricted deployment branches (main) and required approval where supported. Add environment secrets: CLOUDFLARE_API_TOKEN (least privilege Worker deployment and custom domain permissions), CLOUDFLARE_ACCOUNT_ID, ROOTTRAINER_INVITES (JSON map team slug to unique random invite, 24+ characters; generate securely), TRIVIA_ADMIN_KEY (random 32+ characters). Never commit or post these values. Legacy team codes are accepted only by the private administrator bootstrap endpoint, never public registration.
4. Run Actions > Deploy RootTrainer manually on main. It runs engine tests, a dry-run bundle and browser smoke tests before deployment, then checks /api/health. Verify DNS/TLS and two independent browser accounts, same-team duels, cross-team privacy, recovery, daily and weekly ranks, and mobile layout. Do not share the link until smoke checks pass. Share invite privately. Keep team groups voluntary; scores are not job performance measures.
5. Owner tools (bearer key, no browser session; never put the key in a URL or a shared client; the authenticated activation form below is the supported browser exception):
   ```sh
   K=$(your-password-manager get roottrainer-admin)   # however you store it
   H="Authorization: Bearer $K"
   curl -sH "$H" 'https://roottrainer.app/api/admin/reports?team=TEAM'                     # report queue
   curl -sH "$H" -H 'Content-Type: application/json' -d '{"id":"QUESTION_ID","action":"pull"}' 'https://roottrainer.app/api/admin/reports?team=TEAM'   # dismiss | pull | restore
   curl -sH "$H" 'https://roottrainer.app/api/admin/members?team=TEAM'                     # members: id, name, joined, devices
   curl -sH "$H" -H 'Content-Type: application/json' -d '{"id":"PLAYER_ID"}' 'https://roottrainer.app/api/admin/members/remove?team=TEAM'   # remove a member and their data
   ```
6. Emergency switch: removing a team from `ROOTTRAINER_INVITES` (and redeploying the secret) signs everyone in that team out and blocks recovery, without deleting data. Putting it back restores access. A missing or malformed secret blocks everyone (fails closed). Changing a team's legacy code does not invalidate issued invitations or sessions.

## Developer invitations (optional, one account)

The existing admin bearer key can explicitly authorize one existing RootTrainer account to manage invitations for every configured team. This does not change its gameplay team, provide cross-team rankings or make it a member of other teams. Ordinary organizers remain limited to their own team. The privilege is not inherited, and deleting the account removes it.

1. Sign in to your existing account at **https://roottrainer.app**. Open **Account → Account details → Developer activation**. Your current team is displayed on Account and your player ID can be copied under Account details. No command line or player-ID lookup is required.
2. Enter the production `TRIVIA_ADMIN_KEY` once and select **Activate Developer access**. Enter the key only on the genuine HTTPS RootTrainer site, on a trusted device. It is submitted to the same-origin authenticated endpoint, compared server-side, and not saved in browser storage or persisted by the activation handler. Do not paste it into chat, a URL, or a shared device. Failed attempts are limited to 5 per account and 10 per network address per 10 minutes. Missing or invalid production keys fail closed.
3. On success, **Account → Invite people** shows the destination team selector. Select the destination and generate a personal or room QR code. Your gameplay team remains unchanged. If a different developer already exists, browser activation cannot replace it; use the owner-only command below.
4. Open **Account → Create a team**, enter a team name and select **Create team**. The new team is selected in **Invite people** automatically. Generate a personal or room invitation. No new GitHub secret or deployment is needed for each team. An invite into an empty team creates an ordinary member, not an organizer.
5. Before sharing invitations, verify production with two independent browser profiles. Confirm the invite lands in the selected team and the recipient cannot discover other teams.

### Learning access by team

In **Account → Manage existing teams → Learning access**, the developer can select scored quizzes, practice (including missed questions), lessons, Quick Reference, daily challenges and duels independently for each team, including existing secret-backed teams. Save the selection. All current features are enabled for teams without a saved policy. A saved policy is an explicit allowlist; new feature IDs added by future releases must be explicitly enabled for customized teams.

The Worker rejects new disabled round starts and duel invitations, and authorizes requests for the lesson and reference modules. The UI hides disabled activities and checks deep links against current permissions. Changes apply to subsequent server requests and on navigation/refresh; previously delivered public learning material cannot be recalled. Current rounds may finish and historical results, rankings, awards, account settings and team progress remain available. Policies are activity-level, not individual question/topic filters: daily, practice and duels can still use questions from the shared bank when enabled. No extra hosting or redeployment is needed to edit team access.

### Managing teams

- Developer-only: create up to 50 managed teams, view team members, rename teams, disable and reactivate them. Names are 1–40 characters and unique case-insensitively. Internal IDs are random and immutable, so renaming preserves accounts, rankings and progress. New teams are invite-only; there is no setup code to distribute.
- Existing secret-backed teams remain active and unchanged; their names and availability remain controlled by deployment configuration. No migration, copy or secret replacement is required. Keep at least one valid configured team. Missing, invalid or empty configuration blocks all sessions, including managed teams. Never add a managed ID to the secret map; a collision fails closed.
- Disabling a managed team blocks sign-in, recovery, invite redemption and subsequent gameplay API requests without deleting data. The developer cannot disable their own team. Reactivating restores access, including still-valid sessions and unexpired invitations; cancel invitations before disabling if they must not work later. Team names/member lists are private to the authorized developer; the player's own team name is visible to that player. No cross-team gameplay access or membership switching is introduced.
- Rollback warning: older code does not recognize managed teams. Do not downgrade to a version before this registry after inviting users into managed teams; their data would remain stored but sign-in would fail until compatible code is restored.

**If the admin key is lost:** GitHub cannot reveal saved environment secret values. Use your securely saved original key, or deliberately replace only `TRIVIA_ADMIN_KEY` in the production environment with a new securely generated 32+ character key, then run the approved production deployment. This changes the admin bearer credential; do not change team invite secrets or session data. Existing developer grants are not revoked by key rotation.

**Optional CLI fallback / transfer / revoke:** use your private admin shell and existing `H` header above. Substitute the actual team slug and exact player ID, shown in Account details.

```sh
curl --fail-with-body -sH "$H" -H 'Content-Type: application/json' \
  -d '{"id":"PLAYER_ID","action":"grant"}' \
  'https://roottrainer.app/api/admin/developer?team=TEAM'
```

The bearer-only grant command can replace an existing developer. Use `"action":"revoke"` with the authorized ID to remove access. Existing invitation links retain their usual expiry and can be cancelled separately.

## Accounts, privacy and limits

- Joining: public registration accepts only issued personal or room invitations. The organizer (or explicitly authorized developer) invites people from **Account → Invite people**: a QR code and link that works once for 7 days (one person), or a **room invite** for up to N people for 15 minutes to 4 hours (put it on screen in a meeting). Invites can be cancelled; the list shows who joined.
- **Passkeys** are the main way back in: right after joining, players are offered **Save a passkey** (Windows Hello, Face ID, a phone fingerprint, or Google, Apple or Microsoft Edge password managers), and the sign-in page has **Sign in with a passkey**. Verified in the Worker with WebCrypto (ES256/RS256, origin, site, one-time challenge, counter); only public keys are stored. Account lists and removes them.
- Players sign in on another device with **Account → Link a device** (a one-time QR code that lasts 5 minutes). The recovery code is an optional fallback.
- If the organizer deletes their account, the role is left vacant (never passed to someone else). Public team-code registration remains closed. To assign it directly: `curl -sH "$H" -H 'Content-Type: application/json' -d '{"id":"PLAYER_ID"}' 'https://roottrainer.app/api/admin/owner?team=TEAM'`.
- Sessions: 30 days, sliding (renewed when used after 15 days), at most 10 devices per account. Recovery codes, session tokens and client IPs are stored only as SHA-256 hashes.
- Players can make a new recovery code (old one stops, other devices signed out), sign out everywhere, and delete their account (team data deleted; past daily/duel scores stay on boards as "Former player").
- Lockout counts failed invite/recovery guesses only (10 per 10 minutes per address), so an office behind one NAT can all join. Sign-ups: 30 per hour per address; 250 members per team. Expired sessions and rate-limit windows are swept daily.
- Use nicknames, no employee identifiers or real company logs. Scores are not job performance measures.
- No offline competitive scoring; the PWA offline screen holds no private state. Incident Response and Spot the Bug are scored scenario rounds, not yet multi-step branching labs.

Cloudflare docs: https://developers.cloudflare.com/workers/configuration/routing/ ; https://developers.cloudflare.com/workers/configuration/secrets/ ; https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ .

### Private legacy organizer recovery

If a configured team has no organizer and no developer can issue invitations, a trusted administrator can bootstrap a replacement using both the existing private admin bearer key and the matching configured legacy team code. From a private administrative shell, POST JSON with `name` and `invite` to `/api/admin/bootstrap?team=TEAM`, with the existing bearer Authorization header and Content-Type application/json. Do not put credentials in URLs, logs, shared command history or chat. Save the returned recovery code privately, then use Other ways to sign in → Recover account and register a passkey. The endpoint refuses occupied organizer roles and managed teams without a configured code. If an existing member can take the role instead, use the existing admin owner endpoint. New teams are always created in the Developer account, not via this recovery route.
