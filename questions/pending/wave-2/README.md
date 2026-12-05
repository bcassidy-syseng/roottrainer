# RootTrainer Wave 2 — review batch

140 newly authored candidates, 20 in each existing category. 56 easy, 56 medium, 28 hard. Existing active banks contain 136 questions; accepting all would yield 276. Existing IDs and live data remain untouched. All candidates explicitly reviewed:false. Do not merge expecting them to appear in the app.

## Independent review and promotion (Claude)
1. Read all seven pending JSON files against the current curated bank. Verify each answer, source URL and relevant version/distro qualification against primary documentation. Check distractors for alternate correct answers, remove repetitive concepts and improve difficulty calibration. Source references are supplied, but not every URL or claim was individually opened by the author.
2. Preserve the first-answer-is-correct convention, unique sequential IDs, explanations and the optional snippet limits. Keep all seven category IDs. Never include employer or production data. Synthetic examples are not commands to execute on a real machine.
3. After independent approval, append only accepted records to corresponding questions/curated/*.json with reviewed:true and actual reviewedOn date. Preserve original rows and IDs. Remove promoted files from pending and remove or adapt test/wave2-pending.test.js in the same promotion commit; do not leave a duplicate active ID. Recalculate counts if rejecting questions.
4. Run npm test, npm run check:bundle and relevant browser checks. Confirm question pool includes accepted IDs, rounds, practice, daily, prestige and existing player history are not broken. Review the Worker bundle size. Merge and run the owner-controlled Deploy RootTrainer workflow only after approval.
5. Do not bypass the review gate or deploy an unreviewed candidate.

Validation author actually executed: loaded all existing and candidate banks via GitHub, checked 276 unique IDs, normalized answer uniqueness, per-category counts, difficulty 8/8/4, explanation length, HTTPS URL syntax, snippet length/lines, prompt collisions and combined longest-answer ratio. Final wording cleanup and pending-bank test added; npm test and deployment not executed by author. This is content-only, no game mechanics or service changes.
