# Team topic assignments

Topic availability is independent of team feature access and competition mode. Developer-only Account → Team administration → Manage existing teams → Assigned topics provides per-team checkboxes and All topics / Clear all controls; the Save button commits the selection. The global catalog is available only to the existing developer administration endpoint. No production team is modified by deploying this change.

Existing teams without an explicit assignment retain all previous topics; Crucial Conversations is initially opt-in. Explicit selections are stable ID lists, including an empty list. New future topics are not automatically added to an explicit selection. Mixed is derived from selected topics, not separately assigned. Disabled topics are absent from topic browsing, search, new scored rounds, direct practice, missed/review queues, new duel selection, coverage summaries, and category leaderboards. Existing earned records are retained and may remain visible in history. Disabled topic-specific milestones are unavailable. Quick Reference is a separate existing team feature and is not a quiz-topic assignment.

Changes apply to subsequent requests; already-open rounds can finish. A daily challenge that has already been attempted keeps its original question set for fairness. If its set contains a newly disabled topic, new attempts pause until midnight Eastern; existing attempts can finish. A not-yet-started duel with a disallowed question cannot start. If a topic is reenabled, its prior progress returns. The existing 60-question daily eligibility threshold remains (unless fewer than three sufficiently large enabled topics exist), so the new 30-question starter bank is not guaranteed to appear in every daily mix.

Lesson navigation, progress writes, offline packs and offline replay honor assigned topics. The shared authored online lesson module remains protected by the existing Lessons feature gate, not intended to be a confidential topic-level content store. Offline packs are invalidated once reduced topic permissions are observed; while disconnected, existing locally downloaded material may remain until its current lease expires. Topic assignment does not replace the existing authentication or feature restrictions.

## Crucial Conversations starter bank

30 original workplace/IT engineering scenarios, 10 foundational, 10 applied, 10 advanced. Sources are public Crucial Learning material (official course overview, glossary and skill summaries); this is independent supplemental practice, not the vendor's official course, certification or assessment. No licensed course questions or training assets reproduced. Independent Claude/human content review remains required. Existing timed scored-round mechanics are unchanged; unscored Practice is available for thoughtful reflection.

## Verification

New Worker integration tests cover developer authorization, origin validation, invalid IDs, team isolation, default compatibility, empty selections, mixed, daily, duel, practice, retention and offline/lesson policy. Browser regression tests check the removed header copy and existing layout. Strict screenshot thresholds remain unchanged; the four Collaborative Home PNGs require review and refresh for the removed label. No merge or deployment performed.
