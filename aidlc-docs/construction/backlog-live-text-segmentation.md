# Backlog: split the live text when segmentation fails

**Status:** proposed, not started. Added 2026-10-19 from the v0.5.0 staging QA (rc.3, manual test by the reporter); not a regression of this release and not fixed in it.

## What happened

During a manual test in Chrome (speech recognition by the browser, not Azure), the live results never split off into a segment. The whole session stayed one very long live text. When recognition was stopped, the result was a single huge segment, and the caption screen did not let the user scroll up inside it. Nothing in the app reported a problem.

Segments matter beyond display: each segment is the unit of translation (`SegmentTranslationSession`), of broadcast to viewers, of language tagging (rc #21) and of the transcript. One endless segment means one endless translation request, nothing for a viewer to see until it ends, and no history to scroll.

## Where segments come from today (read in the source, not run)

`web-recognition.service.ts` turns text into a segment in three places: when a result is final (`isFinal`) and its debounce fires, when the browser's recognition session ends (the `end` event, which is when `mostRecentOutput` is appended), and through a segmentation debounce (`SEGMENTATION_DEBOUNCE_MS`, 1.5 s on desktop, 10 s on mobile, 1 s when the history length setting is 0) that stops the recognizer after a pause so that its `end` event runs and a segment is cut. All three depend on the browser reporting a final result or a pause. Speech without pauses, a recognizer that keeps returning interim results, or one that never marks a result final therefore produces no segment. `AzureRecognitionService` only appends on the SDK's `recognized` event, so a stream that never produces one has the same gap.

The cause in the reporter's session is not known (no console log was captured), so a first step of the work is to reproduce it: continuous speech without pauses, or whatever the test did.

## Proposal (reporter)

Once the live text grows past a given number of characters, split it into a segment at the end of a sentence, found by its punctuation (`. ! ?` and the equivalents of other scripts).

## Things to settle when this is picked up

- **Reproduce first.** Capture the recognizer events during a long run without pauses, to see whether results are never final, the debounce never fires, or `end` never comes.
- **The limit.** A character count, or a word count, or time; whether it is one value for all languages (scripts without spaces, such as Chinese, count differently); whether it is a setting.
- **Finding the boundary.** The sentence end nearest to the limit, searching backwards; what to do when the text has no punctuation (the Web Speech API often returns none; Azure adds it): cut at a word boundary at a hard limit, or wait.
- **Interim text.** The live text keeps changing until it is final. Cutting a segment out of text that the recognizer may still revise means the remainder has to be re-based, or the revised text will repeat what was cut. Check how Chrome and Azure revise earlier words in a long result before choosing where the cut may fall.
- **Both engines.** The same rule should apply to `web-recognition.service.ts` and `azure-recognition.service.ts`, ideally through one shared helper in the segment model (`CaptionSegmentHistory` or next to it) so it is testable without a recognizer.
- **Everything downstream.** Translation, the broadcast payload, the transcript (`addTranscriptSegment`), language tagging for bilingual models (rc #21 tags final segments; a cut segment is a final one) and the OBS feed all take segments; a forced cut should look like any other.
- **The scroll problem.** The caption screen not scrolling up inside one very long segment, once recognition stops, is a separate defect from the missing split, though the split makes it rare. Check whether a single long line can still occur (a speaker who never pauses and never ends a sentence) and make it scrollable regardless.
- **Tests.** A pure function for "where to cut" with cases for each script and for text without punctuation, plus a recogniser-level test that feeds one long interim result.
