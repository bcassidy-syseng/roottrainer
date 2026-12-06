# Weekly Encounters — rematches, Chronicle and magic items

Stacked after PR #94 and Monster Intrusions. A survived encounter returns the same monster on the immediately following Monday. Its visual corruption changes palette and name, up to three evolution stages. HP remains adaptive; no punitive numerical multiplier. Gaps do not fabricate encounters or extend streaks. Prior survivor dialogue is displayed in the Chronicle's JRPG box; evolved boss taunts use the existing rematch bank.

Defeat immediately awards one fixed magic item per team/week, transactionally with the HP transition. Four regular Epic and four evolved Legendary relics, with original pixel icons, name, lore and rarity. A redemption trophy accompanies evolved victory. Loot belongs to the team; no individual thresholds, combat modifiers, scores, purchasable loot or probability. Current drop appears beneath the existing JRPG victory dialogue, and persistent collection counts remain after the 12-week Chronicle window expires. Consecutive Monday victories increase current/best streak; missing a week resets current streak after the week concludes. Perfect month means every Monday-starting encounter in one Eastern calendar month was defeated; it unlocks one shared trophy. Existing retained legacy victory records backfill once; older history unavailable to the migration cannot be reconstructed.

No scheduled jobs, new infrastructure, or player-identifying data. Fixed catalogue counts plus bounded recent history and month list. Initial art is simple original pixel sprites and recolors; further hand-animated designs remain a polish task. No production team settings changed. Added engine and browser tests. CI pending. Do not merge until dependencies and verification are complete.

## CI correction

PR run 47618705997 at 19b978f passed 211/212 unit tests. The legacy branding guard rejected intentional magic-item wording; browser run 47618705929 stopped at the same unit test before bundle or browser checks. Permit only the three exact approved loot labels in app.js while preserving the existing inherited-brand checks everywhere else. Browser assertions explicitly check the acquisition and collection labels. No scoring, loot, encounter or visual behavior changed. Fresh CI pending.

Relics & Enchantments adds personal charges and abilities in a later stacked PR. The cosmetic collection remains permanent; ranked scoring is unchanged.
