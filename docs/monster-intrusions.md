# Monster Intrusions

Stacked on PR #94. The weekly monster occasionally appears in an inline JRPG dialogue card while browsing Play, Quick Reference list, Playbooks list, progress, achievements or topic overview. It never covers the dock, traps focus, interrupts a question, duel, active lesson, detail view, editor, input, sheet or authentication. Rare 5% client chance per eligible navigation; server account-wide 45-minute cooldown and at most three claims per Eastern calendar day, even across devices. Eight-second dismissal, pause while dismissal button is focused, instant close on interaction, route change, hidden tab or sheet. Reduced-motion preference disables animation. No background polling. 232 original technical taunts (58 per monster) with health, browsing context, weekly introduction, one farewell per defeated encounter, and future rematch dialogue. The rematch group activates only if a future encounter engine supplies actual generation/rematch metadata. Recent 24 dialogue IDs are stored per account to avoid repetition. Players can opt out in Account without losing encounter progress or rewards. Server rechecks team membership, encounter enablement and preference. No names, individual learning results or inactivity shaming.

## Follow-up approved encounter mechanics

- Surviving monsters return in evolved form; a rematch uses adaptive health rather than punitive escalation.
- Unique victory dialogue, victory streaks, redemption trophies, perfect-month rewards, and collectible Encounter Chronicle.
- Magic item drops: one team-wide collectible unlock per defeated weekly encounter, recorded idempotently at defeat. A themed original magic item per monster, with rarity and cosmetic lore; variants for evolved/rematch victories. No purchase, random paid chance, gameplay advantage or individual contribution threshold. All current teammates share the unlocked trophy collection. Items remain earned after a loss; decide exact artwork, loot table and reward presentation in the encounter rewards PR. Display drop announcement in the JRPG encounter dialogue and add the item to the Chronicle, without interrupting learning. The encounter rewards follow-up implements these rules; see docs/encounter-rewards.md.

## Verification

Unit/integration and browser tests verify policy, cooldown, daily cap, cross-device preference, disabled team, safe routes and no overlay. CI pending. No merge or deploy.
