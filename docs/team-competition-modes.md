# Team competition modes

- Collaborative: no individual leaderboards (even for Developer); personal scores and Prestige retained, group achievement counts and rank/record comparisons removed from player-facing responses. Team Progress exposes aggregate completed scored-round totals only after three contributors. No quotas, employee rankings or participation targets.
- Friendly: anonymous daily/weekly rankings, own row marked You. No permanent standings, named record or other-player prestige/achievement comparisons. Anonymous scores may still be inferable in small groups; this is not strong anonymity.
- Competitive: existing full leaderboards.
- Duels remain direct participant-only voluntary challenges, controlled independently by learning access. Decline remains available.
- New teams default Collaborative. Existing teams without a stored choice retain Competitive until the Developer changes them; select Collaborative for the workplace team explicitly. Invalid persisted modes fall back to Collaborative.
- Mode changes do not remove historical data. Previously displayed data cannot be recalled. Current authenticated responses use saved policy; concurrent requests already authorized before a mode change and already-rendered pages are not retroactively revoked. Reload/navigate to see changes. No new announcements or external integrations; production Hub has no outbound announcement integration. If one is added, enforce competition policy before sending.
- Team totals are not anonymous against all inference attacks (e.g., repeated observations in small teams). No names, individual metrics or identifiers in aggregate response. Consider bucketed or delayed aggregates as a follow-up if needed.
- Only immutable Developer grant can change mode, using same transactional role recheck as learning feature settings. No new role or permission.
- PR includes the placement change proposed in #64 (Leaderboard/Team Progress below Daily); if #64 is merged first reconcile that small overlap. No merge/deploy. Full npm and browser tests pending CI. Independent security review required.
