# Monster Portal and original eleven-monster bestiary

Developer-only entry under Account and in the team administration list. Developers also see a discoverable Monster Portal link in Team Progress when encounters are off. The authenticated /api/teams/monsters GET/POST is checked by the Worker and the Accounts Durable Object; the existing developer grant is rechecked inside transactions, including after revocation. No individual contribution or private account data is returned by the admin endpoint. The old team encounter enable endpoint remains compatible, while the editable controls move into the portal.

Per active team: enable/disable, one-time next boss, allowed roster, adaptive/fixed HP (300–25,000), rematches, individual damage cap (100–3,000 per week), six learning-activity damage values (0–100), taunts enabled, cooldown (45–1,440 minutes), daily limit (0–3). Player opt-out remains personal. The 5% safe-navigation chance, no-interruption rules, 3-charge relic cap and ranked-score protections are intentionally fixed. Existing saved fights retain their original HP and damage rules; new tuning and queued boss apply only when the next encounter is created. A queued override is consumed once, and overrides automatic rematch. Disabling does not delete earned history. Read-only preview never creates an encounter or spends a charge.

## Art and personality

Original ten approved dark-fantasy 32-bit JRPG character designs, plus The Purrminator, a cute tabby who naps when the encounter is completed. Eleven individual transparent WebP files, roughly 0.8 MB combined, served as static assets. Existing four stable boss IDs are unchanged. New artwork replaces the tiny old SVG grid sprites on Team Progress, the portal and intrusions. Pixel-art character sheets are static original art, not hand-animated sprite cycles; existing CSS motion states remain, and reduced motion is respected. Evolved forms use CSS color/effect variations, while the cat remains cute. Cat victory means nap achieved, not visible injury. All speech uses JRPG dialogue, with a safe state preview in the bestiary. Seven additional character-specific banks of 56 lines (392 new lines) join the existing 232 lines.

New monsters use the existing eight relics based on their themes (no new item effects or charge types); existing loot and history are preserved. Cat drops the Hourglass or Seal. The first release of this portal intentionally does not add destructive reset controls, arbitrary damage injection, manual item grants, or custom text that could shame players.

## Verification

Binary asset Git object hashes were checked against the generated original WebP files before committing. Added unit and browser regression coverage to verify permissions, validated settings, snapshot/queue behavior, asset rendering, and the cat. CI pending. Stacked on the encounter rewards branch (PR #96, which already contains the merged #97 changes). The prerequisite branch must land on main before deployment. No merge or deployment.

## CI correction

Push run 47625820418 passed unit and bundle checks and 207/208 browser tests. The sole failure was the old Duel preference failed-save checkbox race, already corrected on main by PR #99. Backport that exact deterministic regression test (pending state, payload, rollback and confirmed server preference). No production behavior or visual baseline changes. Fresh CI required.
