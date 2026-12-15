# Backlog: one "Languages" settings tab

**Status:** proposed, not started. Added 2026-10-18 from the v0.5.0 staging QA (finding #4 in `u12-release-and-staging/rc-findings.md`); the reporter chose the backlog over the release candidate.
**Why:** language choices are split across two settings tabs. The "Look & Feel" tab holds language settings, and the translation tab holds language settings too, but only while translation is switched on. A user has to know which tab owns which language setting.

## Request

Merge the language settings and the translation settings into a single tab called "Languages".

## Things to settle when this is picked up

- **What moves.** The spoken language and dialect, the interface language, the translation switch and mode, the target language, and the model download/status block. Layout settings (split orientation, pane order, PiP content) are not language settings; where they go is an open question.
- **One screen, two kinds of setting.** The translation target and display mode only make sense while translation is on; the spoken language always does. Decide what is hidden or disabled while it is off.
- **Related findings.** #1 (the model download button must be disabled while translation is off) disappears if the download block only exists when translation is on; #21 asks for a note in the settings screen that a bilingual model renders whichever language is spoken, which belongs in this tab.
- **The conversation feature.** The swap code (`swapTranslationLanguages`, `canSwap()`, the swap strings) was kept in place for it; the swap button was removed from the UI in v0.5.0 (#13). This tab is a natural place to decide where a swap control would return.
- **Mechanics.** Settings persistence (U8) stores the translation settings as one object, so a tab move should not need a data migration; check. New or changed tab and heading strings go through the translation script for the other locales (never by hand). Existing test ids on the translation controls (`zc-translation-*`) should stay stable, since specs and any later browser tests refer to them.
