# Result presentation update

This change is limited to Result UI, display copy, and Result voice wording.
Recognition, denomination fusion, authenticity decisions, thresholds, backend,
camera, localization, scan lifecycle, voice-manager architecture, and API calls were
not changed. The existing history-save request and scan-again handler were preserved.

## Spelling audit

Searched mobile source, native module source, assets, and scripts for both case
variants of `Denominatio`, then checked for standalone or misspelled occurrences.
No literal `Denominatio` misspelling was present. Valid `denomination` variables,
history strings, accessibility labels, and voice strings were already correctly
spelled and were left intact.

The existing Result label was `DENOMINATION`. The new summary component renders
exactly **Denomination**. It occupies the full card content width, wraps when needed,
and does not use a truncating line limit. The amount adapts to the available width.

## Normal result layout

The result uses the existing dimensional card and theme. The hierarchy is:

1. Large dynamic amount, such as `₹10` or `₹500`.
2. `Denomination` and the dynamic numeric description, such as `500 Rupees`.
3. A strong status with an icon and text: emerald/checkmark REAL, warning/cross FAKE.
4. `Why Real` or `Why Fake` with up to three existing evidence reasons.
5. The primary **Scan Another Note** action.

The previous visual-assessment disclaimer is retained as quiet footer copy.
Repeat result, save, home, and the existing other-side action remain available as
secondary text controls. No new scan or analysis action was introduced.

## Evidence and other statuses

Positive observations are used only for REAL; suspicious observations are used only
for FAKE. When those lists are absent, the UI can display existing matching feature
details. It never creates example evidence or derives a new authenticity result.

Reasons retain the existing analysis order and full wording. Whitespace and leading
bullet marks are cleaned, and repetitions differing only in punctuation, capitalization
or articles are deduplicated. At most three distinct reasons are displayed. Diagnostic
strings and raw JSON are excluded. Evidence is not arbitrarily truncated, avoiding
loss of qualifications or negations. All underlying observations remain unchanged.

An inconclusive result shows **UNABLE TO VERIFY**, the known denomination, and one
existing limitation or assessment message under `Why`. A local denomination remains
visible if security analysis was unavailable. INVALID shows **No supported currency
note was detected.** Unsupported ₹2000 retains its existing unsupported explanation.
These cases use **Scan Again**. Processing remains a nonfinal “Checking note” state.

## Voice and accessibility

REAL speech begins `500 rupees. Real.` and can include one existing displayed reason.
FAKE speech begins `Warning. 500 rupees. Fake.` and includes up to two distinct
existing displayed reasons. Recognition/assessment confidence, model names and fusion
metadata are no longer passed into normal Result narration. Existing invalid,
inconclusive and unavailable voice handling remains supported.

The existing screen-owned voice hook, scan-ID binding, warning priority, haptic
feedback and repeat action were preserved. Scan Again/Scan Another Note still calls
`voice.leave()` before resetting the scan or navigating. Result focus remains on the
accessible result heading. Secondary controls have 48px minimum touch targets and
accessible button roles. Text scales and wraps; the amount can shrink to fit its row.

## Development diagnostics

Recognition confidence, assessment confidence, decision source, feature details,
TFLite scores, top/second classes, margin, OCR reliability, Gemini confidence, ROI
information, fusion status and raw diagnostic JSON remain available behind the
collapsed **Show developer diagnostics** control under `__DEV__`. The existing
development image previews are preserved. Diagnostics are excluded from the screen
reader tree and are never rendered in production.

## Files changed

- `src/app/scan/result.tsx`: simplified composition, primary/secondary actions,
  normal speech inputs, and the DEV-only diagnostic toggle.
- `src/components/ScanResultSummary.tsx`: new presentation-only result card.
- `src/components/resultCopy.ts`: selection and deduplication of existing evidence.
- `src/security/SecurityVoiceMessage.ts`: concise Result speech, without confidence.
- `tests/accessibility-outcomes.test.ts`: updated Result wording expectations.
- `tests/production-decision-pipeline.test.ts`: updated speech expectations only;
  recognition/decision assertions remain intact.
- `tests/result-copy.test.ts`: evidence selection, bucket separation, immutability,
  missing evidence, diagnostic filtering and concise speech checks.
- This report and `result-real-preview.png` / `result-fake-preview.png`.

## Validation and delivery

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: **336 tests passed across 22 files**.
- Browser review of the actual result-card component at 390px and 320px widths:
  REAL, FAKE, inconclusive with large text, and INVALID.
- Preview images use explicit test fixtures, not a claim about a newly scanned note.
  The temporary preview entry and server are removed after verification.

No native Android rebuild is required: these are JavaScript/TypeScript UI and copy
changes, with no new packages, native modules, config plugins or native configuration.
Reload the app's JavaScript to see the updated Result presentation.
