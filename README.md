# RootTrainer

Standalone, voluntary technical trivia at **roottrainer.app**. Uses Cloudflare Workers Free, static assets and SQLite Durable Objects. No Nexus accounts, Discord, employer credentials, external AI or production infrastructure. Four inherited question banks plus Networking & DNS and two synthetic technical labs. Source-linked new questions require independent review before merge.

## Local development

Node 22. Run `npm install`, `npm test`. Create an untracked .dev.vars file with ROOTTRAINER_INVITES={"test-team":"your-local-secret-at-least-16-chars"}; then `npm run dev`. For the browser suite use the fixture code in e2e/game.spec.js, `npx playwright install chromium` and `npm run test:browser` with no other local server running. `npm run check:bundle` validates the Worker bundle without deploying.

## Production: owner-only checklist

1. Review and merge stacked PRs from foundation to release, retargeting the next PR to main if needed. No code has been deployed by these PRs.
2. Confirm roottrainer.app is an active Cloudflare zone in your account; remove conflicting DNS records only after checking what they serve. Keep the Workers **Free** plan, with no paid add-ons. Limits are shared across the account; monitor usage. No cron triggers.
3. Create GitHub environment production with restricted deployment branches (main) and required approval where supported. Add environment secrets: CLOUDFLARE_API_TOKEN (least privilege Worker deployment and custom domain permissions), CLOUDFLARE_ACCOUNT_ID, ROOTTRAINER_INVITES (JSON map team slug to unique random invite, 24+ characters; generate securely), TRIVIA_ADMIN_KEY (random 32+ characters). Never commit or post these values. Changing invites prevents new joins using old codes, not existing sessions.
4. Run Actions > Deploy RootTrainer manually on main. It runs engine tests, a dry-run bundle and browser smoke tests before deployment, then checks /api/health. Verify DNS/TLS and two independent browser accounts, same-team duels, cross-team privacy, recovery, daily and weekly ranks, and mobile layout. Do not share the link until smoke checks pass. Share invite privately. Keep team groups voluntary; scores are not job performance measures.
5. Report moderation: owner uses GET /api/admin/reports?team=TEAM and POST to the same URL with Authorization: Bearer <admin key>, Origin: https://roottrainer.app, JSON {id,action} (dismiss/pull/restore). Keep keys in a local secure tool; never paste in a public client or URL. Admin dashboard not built.

## Privacy and release limitations

Recovery codes are high-entropy bearer credentials, stored hashed; they can be reused and must be protected. Logout revokes that session only; full account recovery rotation, team member removal and retention/delete workflows are still required before broad release. Use nicknames, no employee identifiers or real company logs. Team codes are configured by the owner, not open registration. IP-derived hashes are used for short-window rate limits; storage cleanup/quotas need further review. No offline competitive scoring; PWA offline screen preserves no private state. Browser tests are a smoke suite, not a security audit. Incident Response and Spot the Bug are initial scored scenario rounds, not multi-step branching labs.

Cloudflare docs: https://developers.cloudflare.com/workers/configuration/routing/ ; https://developers.cloudflare.com/workers/configuration/secrets/ ; https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ .
