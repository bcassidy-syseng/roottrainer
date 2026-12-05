# RootTrainer teaching-quality review

Reviewed all 276 currently curated questions, across the seven existing banks. All explanations individually rewritten for transfer: explain the principle, distinguish a common misconception, and provide a safe next step, worked example, limitation or operational application. Correct ambiguous prompts and strengthen conspicuous distractors. Do not introduce new mechanics or change IDs, category assignments or difficulty labels in this content-only revision. Difficulty calibration should be a separate review informed by actual response statistics; current labels are retained to avoid changing daily/achievement behavior without evidence.

- linux-cli: 45 explanations updated; 9 prompts revised; 7 answer sets revised; 25 questions with snippets.
- linux-admin: 45 explanations updated; 8 prompts revised; 5 answer sets revised; 15 questions with snippets.
- ansible-core: 45 explanations updated; 8 prompts revised; 2 answer sets revised; 6 questions with snippets.
- ansible-playbooks: 45 explanations updated; 9 prompts revised; 5 answer sets revised; 12 questions with snippets.
- networking-dns: 32 explanations updated; 11 prompts revised; 0 answer sets revised; 2 questions with snippets.
- incident-response: 32 explanations updated; 7 prompts revised; 6 answer sets revised; 29 questions with snippets.
- spot-the-bug: 32 explanations updated; 7 prompts revised; 0 answer sets revised; 31 questions with snippets.

## Teaching rubric for future questions

1. Teach a mental model, not merely a command flag. Basic recall is useful as a prerequisite; connect it to an applied scenario or an explanation that enables transfer.
2. A prompt provides enough context, assumptions and version scope for exactly one best answer. For incident response, distinguish observed facts from hypotheses and the next least-invasive diagnostic. Use synthetic data only.
3. Distractors should be plausible mistakes in the same decision space, with parallel length and grammar. Avoid absurd distractors, absolutes and answer-length cues. The correct answer remains first in the bank (runtime shuffles it).
4. Feedback is short enough for a phone, normally 2–4 sentences: explain why, identify a misconception or boundary, and show how to use or verify the skill. Avoid restating the answer without explanation. A link is for optional further study, not a substitute for teaching.
5. Prefer read-only checks, test environments and dry-run limitations. Never tell players to run synthetic destructive examples on real systems. Do not present bypassing TLS verification, broad chmod, disabling SELinux or force-resetting a service as routine fixes.
6. Preserve question IDs when testing the same underlying skill. A substantively new skill deserves a new ID; never recycle IDs. If a correct answer changes, test existing round snapshots, daily consistency and practice history.

## Representative corrections
- umask clears bits; it is not arithmetic subtraction in general. Ordinary default modes and lack of default ACLs now explicit.
- Check mode is a request, not a no-change guarantee. Delegation changes execution context; original inventory identity remains accessible.
- --list-tasks cannot expand all dynamic includes. Handlers deduplicate per flush, not forever; successful rescue does not automatically roll back.
- Connection refusal does not prove no listener exists; filtering may actively reject. A growing CLOSE-WAIT count suggests a local closure issue, not conclusive root cause. cgroup counters are cumulative.
- Read-only checks and explicit synthetic warnings replace risky demonstrations where feasible. 

## Verification and limits
Executed a structural audit on all revised bank contents: 276 unique stable IDs; preserved counts/category/difficulty, reviewed runtime flags, four unique answers, HTTPS source syntax, explanation length, code limits, minimum difficulty distribution, prohibited-word rule and correct-answer-length threshold. Existing source URLs mostly preserved; selected Ansible check-mode, delegation, copy documentation and TCP reset semantics spot-checked against primary docs. This is a teaching-quality review, not a complete link-by-link independent technical verification; no invented review dates. Full Node application tests not executed by author. Keep the PR subject to independent review before merge/deploy. No app/UI/scoring changes or deployment performed.

Next recommended learning work: topic-level objectives, deliberate practice of weak skills, scenario transfer pairs (not identical rewording), and optional unscored hands-on labs. Existing missed/guessed replay and no-clock practice are useful; use them rather than adding extra mandatory interactions. Future difficulty labels should represent cognitive demand, not obscure command flags.
