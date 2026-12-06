# RootTrainer review instructions

RootTrainer is a mobile-first systems engineering learning app. A successful change improves practical skill, not just scores or engagement.

## Review priorities
- Correctness and security: prevent authorization bypass, accidental data disclosure, unsafe command advice, regressions in state persistence, and broken user flows. Never expose answer keys before submission.
- Question banks: exactly one defensible best answer; correct answer stored first, shuffled at runtime. Confirm scope, version and distribution assumptions. Preserve existing IDs when retaining the same skill; never recycle IDs. Source technical claims to relevant primary documentation. Distinguish facts from hypotheses.
- Learning quality: teach why, when, and how to verify; address plausible misconceptions; prioritize least-invasive diagnostics and idempotence. Distractors must be plausible and not reveal the answer by length or wording. Do not penalize foundational recall when it supports a later applied skill.
- Practice, daily and prestige: verify continuity across existing users, resumed rounds and bank changes. Avoid additional mandatory clicks, unwanted timers, or intrusive feedback.
- Mobile: review at narrow phone widths, keyboard/focus behavior, touch targets and long code snippets.
- Infrastructure: preserve zero-cost operation. Do not add paid APIs, services, recurring expenses or external telemetry. Check current Worker bundle and storage limits.
- Verification: distinguish executed tests from suggested tests. Run the existing npm test suite and relevant browser/bundle checks when possible. Do not claim that an unexecuted check passed.
- Review feedback: report concrete, actionable issues with file/line references, impact and a proposed fix. Prefer correctness and security over cosmetic nitpicks. Do not automatically merge or deploy.

Independent human/Claude review is still required for technical questions. AI review and static analysis do not certify factual accuracy.

## Privacy and release review
Every PR must assess its data/SDK, authorization, retention/export/deletion, rights/provenance, accessibility, provider/configuration and free-tier impact. Update the inventory and applicable review evidence when behavior changes. Do not mark a gate approved on the basis of AI review alone or place private evidence in this public repository. Run `npm run check:provenance` in addition to existing tests. Production approval is bound to an exact reviewed tree and main commit; see `docs/release-gates.md`. Never weaken or bypass the gate to make CI green.
