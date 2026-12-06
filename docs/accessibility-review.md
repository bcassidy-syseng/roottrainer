# RTPRIV-13 — accessibility rebaseline and review gates

Target WCAG 2.2 Level AA, not a certification or legal conclusion. Baseline #110 (5ec185de022e6b8426e2da5c92d02b1a101329a4). The pending encounter/relic/monster/audio feature branches are not in this baseline; repeat all relevant checks after their actual merge. Reviewed online shell, navigation, quiz and feedback, existing account settings/dialogs, reference/lesson/Playbook controls, offline workspace, legal/credits/security pages and existing accessibility tests by source. No browser, screen reader or production audit executed by this author.

## Findings and changes

| Area / WCAG reference | Current implementation and disposition |
|---|---|
| Bypass blocks (2.4.1) | Add keyboard-visible Skip to main content control in authenticated shell; uses native button and focuses main without changing SPA hash or adding visual clutter. Bare sign-in/round views do not repeat the dock/header. |
| Page titles (2.4.2) | Set route-specific document titles and round completion title; generic labels avoid exposing private content in browser history. |
| Keyboard/focus (2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.4.11) | Existing RTUX-16 focus trap, inert background, Escape, restore focus, roving board tabs and scoped shortcuts retained. Add focus to completed-round heading when replaced controls lose focus. Existing scroll margins and navigation spacing retained; manually verify focus not hidden under fixed dock, sheet or virtual keyboard. |
| Non-color and feedback (1.4.1, 4.1.2, 4.1.3) | Add explicit screen-reader text for correct and picked answers, including correct picked answer. Keep visual check/cross and verdict text. Persistent pre-mounted polite status region receives toast text; visual duplicate hidden from AT. Selection hint gets status role. Verify repeated announcements with actual AT. |
| Forced colors (1.4.11, 2.4.7) | Add system Highlight outlines, selected-state borders, visible progress fills; preserve original theme in ordinary mode. Offline forced-color selection/focus support. |
| Motion/timing (2.2.1, 2.2.2, 2.3.1) | Existing reduced-motion rules and independent haptics retained. Practice has no timer; scored rounds have optional speed bonus, not a question deadline. Check competitive implications and any animation lasting over five seconds; weekly encounter idle animation requires manual review for pause/stop/hide, not just reduced-motion. Pending sound defaults off and remains supplementary; verify actual merged implementation. |
| Contrast (1.4.3, 1.4.11) | Existing unit tests cover selected theme text and feedback pairs. Need computed contrast review of all normal/hover/selected/disabled/error states, focus, icon boundaries, gradients, monster/relic and enlarged layouts. |
| Reflow, resize, spacing, targets (1.4.4, 1.4.10, 1.4.12, 2.5.8) | Existing browser checks for 320–1280px, 200% text and 44px selected reference/nav targets. Add public legal/credits/security/offline reflow test at 320px plus 200% text. Test browser zoom and OS text size separately; verify 24 CSS px WCAG minimum or allowed exceptions, prefer 44px on touch. |
| Offline (1.3.1, 2.4.6, 4.1.2) | Descriptive copy buttons, keyboard-focusable code samples, named knowledge check groups and forced-colors support. Test disconnected and expired packs, focus after sync and copy failure with AT. |
| Authentication and forms (3.3.1, 3.3.2, 3.3.7, 3.3.8) | Existing labels, passkeys, recovery and device links; no new cognitive puzzles or forced MFA. Verify password-manager/autofill, clipboard/paste, native prompts, error identification, recovery instructions and deletion confirmation; ensure focus remains stable on validation. |
| Consistent help (3.2.6) | Legal and security links available outside sign-in; monitored help/contact and alternative private reporting still require owner configuration. No promise of compliance or response deadline. |

## Verification matrix (pending)

- npm test, npm run test:browser, npm run check:bundle, provenance checks. Existing contrast and accessibility regression tests must remain green; new Playwright tests cover bypass, title, forced colors and public-page reflow. No new dependency.
- Keyboard only: join/recover, home, quiz/practice, feedback, review/results, daily/duels, reference, lessons, Playbooks, account/passkey/device link, deletion/export, admin and offline. Tab/Shift+Tab, Enter/Space, Escape, arrow keys in appropriate widgets. Focus visible, logical, no trap except modal with exit, no unexpected action, no concealed controls. Verify keyboard bypass from initial page focus.
- Screen readers: TalkBack/Android Chrome, VoiceOver/iOS Safari, NVDA/Windows with Firefox or Chrome. Verify names, role, state, heading order, status messages, progress/selection, answer outcome and retry, modal boundaries, no private announcements after identity change.
- Reflow: 320/390/768/1280 CSS pixels, 200% text and 400% zoom equivalent, text spacing per 1.4.12, landscape/portrait, OS display scaling, on-screen keyboard, long technical examples. Allow independently scrollable code only where required; no clipped actions or horizontal whole-page scrolling.
- Visual and sensory: forced colors, reduced motion, default sound/haptics, text/icon contrast, meaningful non-color cues, animation controls, no flashing; inspect merged monster assets and audio. Verify animation pause/stop/hide and optional speed scoring fairness before claiming conformance.
- Use a WCAG-aligned automated checker in local test context if approved; automated rules catch only a subset. Conduct manual and AT tests, record exact browser/device/version, fixture, criterion, actual result, issue, severity and fix owner. Do not publish user identifiers or real private records.

Owner/reviewer must resolve critical barriers and remaining findings before release, verify monitored accessibility feedback route and decide on appropriate accessibility statement only after results. No mandatory login change, visual redesign, telemetry, paid dependency, merge or deployment. Tests added, not executed locally.

Reference: https://www.w3.org/TR/WCAG22/
