# RootTrainer retro audio: interaction audit, sound design and implementation

Reviewed the full online route tree and offline workspace on the Monster Portal branch: authentication, navigation, Home, topic hubs, quizzes, daily challenge, Practice, retention, lessons, result/review pages, achievements and Prestige, Quick Reference, Playbooks, Duels, Team Progress, encounters, relics, Account, developer/team/invite controls and Monster Portal. The original sound function was a no-op. This replaces it with a single local synth, no network or audio permissions.

## Audio design and event map

All cues are original compositions using pulse, triangle, quantized wavetable and LFSR noise voices. Late-1990s JRPG menu/reward feel, with unique original DMG/Game Boy-style monster cries inspired by the hardware sound vocabulary rather than any sampled game audio or existing melodies. 44 cue identities, 50 rendered variations, mono 22,050 Hz. Most UI cues last 0.06–0.38 seconds; maximum under 1.2 seconds. PCM peak <=0.60, RMS <=0.20, playback gain 0.50. No music, loops, harsh failure buzzes, countdown beeps, background polling or per-character text noise.

| Surface | Sound placement |
| --- | --- |
| Primary dock, account/back links, command inspection | menu/back, intentional actions only |
| Quiz, practice, knowledge review, daily, duels, enchanted rounds | round-start, select/back, correct/miss variants, next, retry error, combo when already celebrated |
| Completion | round-complete, daily-complete, duel-complete or achievement, one cue on Continue, not repeated result renders |
| Lessons | correct/miss, lesson-complete once newly confirmed; error on failed save |
| Reference, Playbooks | copy on confirmed clipboard success; favorite/remove, save, error on failed copy/save where wired |
| Prestige | prestige fanfare on confirmed new cycle, save on equip |
| Duels | duel-send on confirmed invite, remove on decline, duel-complete after playing |
| Relics | relic-arm, relic-trigger, protect; no scoring changes |
| Encounters | battle-correct with hit texture, battle-enraged on crossing 25%, boss-victory with loot flourish, cat-nap; boss-hit/enraged for newly observed transitions on Team Progress |
| Monster intrusions | unique monster cry on actual visible rare taunt; back on explicit dismissal |
| Bestiary | explicit Hear monster cry for each monster |
| Account and admin | confirm on sign-in, copy on clipboard, save on passkey and confirmed settings/invite/report, error on specific failed mutations |
| Offline workspace | copy, miss, lesson-complete on locally confirmed check, save on download, sync only for requested sync, remove on discard |
| Preview library | all 44 cues including standalone loot sound |

### Eleven voices

Kernel Golem: grinding low stone rumble; Packet Wraith: piercing electrical glissando; Automation Hydra: staggered triple-register growl; Incident Devourer: warped low-to-high howl; Root Revenant: descending spectral moan; Cache Mimic: two snap-and-chatter chirps; Bastion Behemoth: deep siege-furnace roar; Log Lich: haunted wavetable whistle; Deadlock Twins: interleaved contrasting calls; Null Sovereign: deep cosmic sweep; Purrminator: friendly mew and purr. Cat completion is a soft nap cue, not a death scream.

## UX rules

Off by default because this is a professional/mobile app. One device-level Sound effects toggle, shared with offline workspace and other same-origin tabs; independent of haptic/reduced-motion settings. Explicit preview library in Account; individual cry preview in Monster Portal. AudioContext created only after a real user gesture with sounds enabled. No sound on boot, passive route rendering, typing, scrolling, focus, timers, ordinary filtering, old records, automatic sync, background tab or notification. No queues; one voice at a time with higher-priority feedback replacing lower-priority sounds. Short refractory window; same receipt key is deduplicated. Mute or hide stops playback. Unsupported/blocked audio never prevents app use; all status messages remain visible. Sound is supplementary, not a source of truth. Browser activation/device volume can suppress cues, and rapid low-priority cues may be intentionally dropped. Battle receipt is based on actual positive newly credited damage in the existing account transaction; no new poll, write or network request, no personal stats exposed to peers. Direct receipt updates the local Team view baseline to avoid replay. Passive resume/retry GET does not publish a battle cue; a lost response may therefore skip a cue rather than repeat it.

## Verification / export

- `npm test`: tests the original PCM outputs, length, peak, RMS, distinctness, determinism, monster coverage, playback/mute/gesture/hidden-tab behavior and server battle receipt. Existing offline shell test now includes only the additional public static synth script.
- `npm run test:browser`: accessibility/preferences, offline shell and existing app regression coverage, including new full sound-library opt-in test.
- `node scripts/export-sounds.mjs ./sound-preview`: produces the exact 50 individual 16-bit PCM WAV clips at the app's source amplitude for listening/QA. Runtime playback is half the source amplitude. No binary duplication or external services required.
- CI must finish before merge. Physical phone/speaker audition is not verified by headless automation. Stacked on Monster Portal PR #100; no merge/deploy. No additional hosting costs.

## Global mute / unmute shortcut

Approved placement: immediately left of account initials in the shared header; beside Quit during questions; a compact sticky right-aligned row on bare/loading/result/login screens; offline sticky header. One 44px button, 22px SVG, muted gray / enabled green, stable accessible name and aria-pressed, keyboard operable. Both settings controls stay synchronized in the current page and across tabs. Mute immediately stops audio; unmute previews the existing confirmation cue. No toast, modal, or repeated cue receipt reset on toggling. Offline cache v4 refreshes the updated shell. Explicit reduced-motion emulation corrects the two browser test failures from run 47626570939. Fresh visual regression review required for intentional header change.
