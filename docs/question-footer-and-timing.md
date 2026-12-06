# Question focus and timer consistency

All round modes use the same renderer. Move actual subject, authored difficulty and optional version below the answer/feedback controls. Unknown legacy difficulty is explicitly not specified. Practice remains untimed; the infinity ring occupies the same fixed right-hand timer slot as the scored speed-bonus ring, with a clear no-time-limit label. No extra clicks.

New scored rounds use 1.5× the former adaptive bonus window (rounded to whole seconds, 23–68 seconds). Existing round snapshots and daily/duel sets keep their old timing for consistent scoring between participants. Maximum bonus stays +50; base points and historical scores are not recalculated. Old and new leaderboard scores are not strictly comparable by reading speed. Practice has no timer deadline or score.

Tests cover footer placement, actual mixed subject, missing metadata, feedback, both timer positions across widths, timing bounds and existing round scoring. Full CI pending.

## CI follow-up

PR run 47615277545 at 0339c09 passed unit and bundle checks and 188/192 browser tests. Four failures were two stale assertions repeated across desktop/mobile: advanced practice difficulty formerly in .qmeta, and knowledge review formerly expecting no #timer element. Updated those assertions to verify the new footer placement before and after resume, and the accessible infinity indicator without a countdown or score. No application behavior, test selection or tolerances changed. Fresh full CI pending.
