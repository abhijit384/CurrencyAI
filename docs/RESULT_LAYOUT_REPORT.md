# Result reason wrapping and diagnostics — 3 October 2026

Changes are limited to Result presentation and development QA. A production-source
snapshot comparison found exactly three changed files:
`src/components/ScanResultSummary.tsx`, `src/components/ui.tsx`, and
`src/app/scan/result.tsx`. Backend, TFLite/OCR/Gemini, authentication, recognition,
camera, authenticity decisions, voice and scan lifecycle are unchanged.

## 1. Exact reported text and what is established

The screenshot reportedly ends with:

> RBI seal with tiger and palm tree is visible near the

The actual stored/API/provider string from that physical scan was not supplied and
is not accessible from this workspace. Its missing ending cannot be inferred from
the screenshot. The supplied regression fixture is:

> RBI seal with tiger and palm tree is visible near the expected position on the note.

That fixture now renders completely across three lines at the tested 360 px preview
width. It also rendered completely in the original web layout. Consequently, the
specific phone failure has not been reproduced, and this report does not attribute
it to a proven clamp, backend truncation, or missing words in the model response.
The responsive layout has been hardened and full-string diagnostics added.

## 2. Clamp/fixed-height inspection and string trace

There was already no `numberOfLines`, ellipsis, fixed height or `maxHeight` on the
reason text, explanation, or result card. The existing denomination heading alone
uses `numberOfLines={1}`; it does not constrain reasons. The glass card retains its
rounded background clipping. Its explicit non-shrinking content height now prevents
surrounding layout from compressing the card's contents. Diagnostic image previews
have fixed heights, but they are unrelated to normal reason text.

Read-only tracing found these paths:

| Boundary                   | Existing behavior                                                                                                                                                                                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gemini JSON boundary       | Parses complete JSON; does not slice reason strings. Security normalization substitutes prohibited authenticity words and deduplicates feature IDs; it does not remove sentence endings.                                                                                            |
| Backend text validation    | A 320-character maximum rejects oversized strings; it does not truncate them. No backend changes were made.                                                                                                                                                                         |
| Dedicated security mapping | Copies `observation.reason` into feature detail and positive/suspicious observations. It deduplicates whole strings, without clipping characters.                                                                                                                                   |
| Recovery security mapping  | Copies validated security observations through `DenominationClient` and `CurrencyDecisionEngine` into the final decision without shortening them.                                                                                                                                   |
| Scan state                 | Commits the existing decision. No reason-shortening operation was found.                                                                                                                                                                                                            |
| Result selection           | `resultReasons`/`conciseResultReasons` preserve up to three distinct REAL/FAKE reasons or one existing inconclusive reason. Whitespace/leading bullets are normalized and diagnostics excluded; selected sentences are not cut by character count. These helpers were not modified. |
| Rendering                  | Renders each selected string as unrestricted `Text`.                                                                                                                                                                                                                                |

DEV-only `[CurrencyAI Result UI]` now logs:

```text
{
  scanId,
  reasonCount,
  reasons,
  sourceReasons: {
    observations,
    suspiciousObservations,
    limitations,
    featureDetails,
    message
  },
  upstreamReasons: {
    observations,
    suspiciousObservations,
    limitations,
    recoveryObservations
  }
}
```

The logger receives the actual decision props at the Result presentation boundary.
It logs complete strings without slicing them, never the API payload, images,
credentials, OCR data or score matrices. Logging runs when those props change and
is disabled in production. The upstream fields use evidence already retained in the
decision; they do not introduce new provider calls or capture a raw API response.

If `reasons[2]` contains the full ending while the phone hides it, the failure is in
rendering/device layout. If it already ends at "near the", the UI is displaying an
incomplete input. Compare the source/upstream strings for that scan ID; existing
dedicated backend Security Evidence diagnostics can further identify the received
structured reason. No words are invented to repair an incomplete input. A regression
test explicitly preserves the incomplete string unchanged.

## 3. Components fixed

- `ScanResultSummary.tsx`: non-shrinking full-width reason rows; text grows/shrinks
  within the horizontal row with `minWidth: 0`, unrestricted line count and natural
  content height. Icon width can grow with its glyph, stays beside the first line,
  and does not consume the text's available space through compression. Explanation
  and disclaimer stretch to available width and do not shrink vertically. Added
  full-string DEV diagnostics.
- `ui.tsx`: only the result-card style changed. It now explicitly uses full width
  and `flexShrink: 0`, retaining its existing colors, radius, padding, shadows and
  gradient. Other cards and buttons were not restyled.
- `scan/result.tsx`: bounded, flexing ScrollView with off-screen subview removal
  disabled and content that fills short screens without compressing longer content.

## 4. ScrollView

The Result screen was already scrollable; no second/nested result scroller was
added. Its ScrollView now has `flex: 1` and `removeClippedSubviews={false}`. The
content container uses `flexGrow: 1` and `justifyContent: 'center'`, allowing short
results to center and long results to exceed the viewport and scroll naturally.
The scan button remains in normal document flow after the card.

## 5. Dynamic height and spacing

No fixed result-card or reason height is introduced. Text determines row height;
rows determine the explanation height; the card grows to contain the complete
content. At the tested normal size the reason-to-disclaimer gap measured 26 px,
and the card-to-primary-button gap measured 16 px. Bottom content padding remains
34 px, with the existing safe-area container protecting system insets.

## 6. Large-font behavior

Font scaling remains enabled. No reason has a scaling cap, shrink-to-fit setting,
line limit or forced ellipsis. App large-text typography remains 19/29 px and
normal typography remains 16/24 px. At a 320 px preview width, the actual RN web
components were inspected at text-size multipliers 1, 1.3 and 2, including app
large-text mode. Longer reasons grew well past the viewport while preserving full
text, disclaimer separation and a reachable scan button.

These are web font-size/line-height simulations, not Android accessibility settings
tests. Android device validation was unavailable: the local adb check failed while
accessing its Android configuration directory. No device/global settings were
changed. Actual Android normal, large and maximum practical font checks remain to
be performed after reloading the app.

## 7. REAL/FAKE/UNABLE wrapping

REAL and FAKE share the same unrestricted reason-row layout. Inconclusive and
failure explanations use unrestricted full-width body text. Existing reason count
limits, order, wording, decisions, status labels, disclaimer and concise result
narration are unchanged. Neither Gemini generation nor its prompt was changed.

## 8. Validation

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: **357 tests passed across 23 files**.
- Four additional presentation regressions cover complete long reasons for all
  three assessments, source immutability and already incomplete incoming text.
- Browser checks on real result components measured exactly 1, 2, 3, 4 and 5 lines
  (24, 48, 72, 96 and 120 px) with matching client/scroll heights and no overlap.
- Nine enlarged-text combinations (3 assessments × 3 scales) at 320 px passed full
  text measurement, horizontal fit and positive disclaimer/button spacing.
- At 200% app large-text mode, clicking the primary button successfully scrolled it
  into view. The final inspected button ended at 686 px inside a 720 px viewport.
- No native/device clipping result is claimed from these web measurements.

Reproducible DEV fixtures are in `scripts/result-layout-preview.tsx` and the
loopback-only `scripts/serve-result-layout-preview.mjs`. They render the real summary
and button without recognition/API/camera/voice jobs. With the existing Metro server
on port 8081, run `node scripts/serve-result-layout-preview.mjs`, then use e.g.
`http://localhost:8093/?width=360&scale=1` or
`http://localhost:8093/?width=320&scale=2&assessment=fake&large=true&long=true`.
The preview server was stopped after verification; the existing Metro was preserved.

Saved fixture screenshots:
[complete ₹10 reason](result-layout-real-full-reason.png),
[enlarged-text scroll-to-button](result-layout-large-scroll.png).
These depict explicit test fixtures, not a new scan of the user's note.

## 9. Native rebuild

No native Android rebuild is required. Reload the app's JavaScript. No dependencies,
native modules, config plugins, backend restart or changes to working scan/voice
logic are needed for this Result-only update.

API references consulted:
[Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/),
[React Native Text](https://reactnative.dev/docs/text),
[React Native ScrollView](https://reactnative.dev/docs/scrollview).
