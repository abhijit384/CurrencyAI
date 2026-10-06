# Restored-session Home voice lifecycle

## 1. Root cause and evidence

The supplied device trace shows `/auth/me` returning 200, a Home owner `voice-1`, cancellation (`STOP`), then `DISCARD_STALE` for that owner's `SCREEN_INTRO/INTRO`. Later Home owners `voice-4` and `voice-5` reach `SPEAK`. Home focus/intro submission therefore did occur; the first queued intro lost its owner before native dispatch. Existing stale-speech protection correctly rejected it.

The implementation defect is that Home used the generic immediate focus intro without an authenticated-startup readiness gate or a pending introduction tracked across owner replacement within the same focus. The manager records an intro in its once/dedup state when accepted into its pending work, before the native driver receives it. Home needs to track delivery independently of this acceptance, while retaining the manager's stale checks.

The old device logs contain no cancellation caller or startup lifecycle state. They **do not establish which particular STOP cancelled `voice-1`**, whether the provider's route/activity synchronization initiated that cancellation, or how long native initialization took. There is no `TTS_ERROR` or `DEDUPED` in the provided trace. A skipped focus event, auth failure, and a confirmed native readiness timeout must not be asserted as the observed cause. Added lifecycle logs make those distinctions visible on the next device launch.

Separately, inspection found that the existing shared driver's readiness wait expires after five seconds; an accepted once-message can fail before dispatch. Home now waits on actual native initialization before submitting its automatic intro. A regression confirms that this Home preflight remains pending beyond five seconds. Shared timing and other screens' behavior remain as before.

## 2. Exact files changed for this request

Production:

- `src/accessibility/useHomeVoice.ts` — new Home-only authenticated focus/pending-intro hook.
- `src/accessibility/VoiceGuidanceProvider.tsx` — exposes provider initialization and current route; optional owner-activation gate defaults to enabled; DEV lifecycle diagnostics.
- `src/accessibility/VoiceAssistantService.ts` — non-speaking Home native-readiness query using the existing Expo Speech module.
- `src/accessibility/VoiceGuidanceManager.ts` — optional successful-dispatch acknowledgement; cancellation, priority, dedup and driver behavior preserved.
- `src/app/(tabs)/home.tsx` — switches Home's voice hook; existing speech text, UI and actions preserved.
- `src/app/_layout.tsx` — DEV auth/route/provider startup logs; provider nesting unchanged.

Tests and report:

- `tests/home-startup-voice.test.tsx`
- `tests/restored-home-route.test.tsx`
- `tests/home-voice-readiness.test.ts`
- `tests/helpers/hook-renderer.ts`
- `tests/voice-guidance.test.ts` — dispatch acknowledgement coverage.
- `docs/HOME_STARTUP_VOICE_REPORT.md`

A before/after SHA256 comparison of production files under `src`, `SERVER/src`, `modules` and `assets` confirms only the six production files above changed during this request. Auth/token storage, recognition, OCR, Gemini, scanner/camera, authenticity, result UI, backend, models and native source are unchanged from this request's starting state. Existing changes from earlier requests were preserved.

## 3. Detecting automatic Home focus

The existing `AuthProvider` reads token storage, restores `/auth/me`, resolves `user`, then clears `loading`. The unchanged index route shows its loading state until hydration completes and then redirects authenticated users to `/(tabs)/home`. Home uses Router's existing `useFocusEffect` ownership mechanism.

The Home hook tracks an actual focus session independently from owner reactivation caused by provider activity/settings changes. Eligibility requires resolved authentication, an authenticated user, completed provider startup and agreement between Home's pathname and the provider's pathname. The generic owner hook additionally requires actual focus, app activity and hydrated settings.

Order enforced before narration:

1. Root mounts settings → voice provider → auth → navigation, as before.
2. Provider synchronizes route/settings/activity and installs its listeners; initialization completion is published through a guarded microtask, with no timed speech delay.
3. Auth hydration completes and index redirects to Home; provider setup and auth restoration can overlap.
4. Home gains focus and creates a focus session.
5. Once all eligibility conditions hold, the existing manager cancels previous speech and creates a fresh Home owner.
6. The Home intro stays pending until native readiness resolves.
7. Eligibility/current focus/current owner are checked again before submitting the intro.
8. Existing stop barriers and owner/generation checks guard actual speech dispatch.

DEV logs include `[CurrencyAI Startup]` with `authHydrated`, `authenticated`, `route`, `voiceProviderReady`, and `[CurrencyAI VoiceLifecycle]` events for provider route/activity/setup/cleanup, Home focus/blur, owner creation/release and pending/requested/discarded narration.

## 4. Voice readiness

`prepareHomeVoice()` awaits `Speech.getAvailableVoicesAsync()` without submitting an utterance. It waits on native initialization rather than a fixed delay. Empty voice lists or exceptions log `VOICE_UNAVAILABLE`; no automatic speech is submitted. A later valid focus/activation can try again. No polling or repeated speech loop is introduced. The existing driver remains responsible for all actual speech.

## 5. Pending Home introduction

The current focus session retains pending state while auth, settings, provider activity/route or native readiness are unresolved. A fresh current owner can request the still-undelivered intro once those conditions become eligible. Delivery is acknowledged only after the manager successfully invokes the ready speech driver; queue acceptance alone does not consume Home's focus-session flag.

## 6. Duplicate prevention

Each actual Home focus has a delivery flag. Rerenders and user/profile/context updates retain it. Language/rate changes retain it. Voice off/on and app background/foreground can recreate ownership, but a delivered intro stays consumed for that focus. Explicit Repeat remains available. Stop or Repeat during initialization suppresses the pending automatic intro. The manager's existing once-message protection also remains intact.

## 7. Stale introduction cancellation

Deferred readiness callbacks verify effect validity, the original focus session, current auth eligibility, current voice preference, actual navigation focus and manager ownership. Navigation, logout, unmount, background activity and owner replacement invalidate old work. The central manager additionally verifies owner and utterance generation after native stop/readiness barriers. A delayed Home intro cannot take Scanner or Login ownership.

## 8. Manual navigation regression

Pass: navigate Home → History → Home creates a new focus session and speaks one new Home intro. A subsequent rerender does not repeat it. Pending Home → Scan gives Scanner ownership and produces no Home speech. Logout → Login produces no late Home speech.

## 9. Automatic startup regression and validation

Pass: tests using the actual auth provider and index component restore a fixture stored token through `/auth/me`, automatically redirect to Home, and dispatch exactly one intro. Additional tests simulate slow native readiness, auth/route transitions, startup AppState synchronization, settings changes, pending cancellation, manual return and brief background/foreground.

The unchanged no-session flow goes to **Welcome**, then Login when selected. Both introductions are verified; routing semantics were preserved rather than changing the initial route to Login.

Tests use React's installed reconciler with native/navigation boundary mocks. They verify ownership and speech-driver calls, not audible speech on an Android device. Updated device confirmation was requested; the supplied earlier logs show the pre-fix failure, not a post-fix success.

Validation: `npm run typecheck`, `npm run lint`, `npm test`. Final suite: 374 tests in 26 files, all passing.

## 10. Native Android rebuild

No rebuild is required. Changes are TypeScript/React lifecycle code and tests; no native module, dependency, plugin or Android source was changed. Reload the existing development app to pick up the updated JavaScript, then launch with the saved session and verify one Home intro without navigation.
