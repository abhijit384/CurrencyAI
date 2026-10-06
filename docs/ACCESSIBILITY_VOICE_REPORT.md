**CurrencyAI accessibility and voice implementation — 3 October 2026**

The code and automated regressions are implemented. Physical TalkBack, audible interruption behavior, large-font rendering and a covered-screen usability trial remain unverified: `E:\Android\Sdk\platform-tools\adb.exe devices -l` returned an empty device list. This report does not certify independent blind use from unit tests. Capture uses the requested safe fallback: a user-started hands-free countdown plus an immediate Capture button. It does not claim live CV readiness.

1. **TTS infrastructure found.** The app already used `expo-speech` 57.0.3 through `VoiceAssistantService.ts`. The old wrapper had no screen/scan ownership; calling native speak could append to the engine queue. Installed Expo is 57.0.9 and React Native is 0.86.3. The installed Android module also has a `delayedUtterances` list during engine initialization; its native stop calls `textToSpeech.stop()` without clearing that initialization list. The new adapter waits for the non-speaking voice query before submitting text, with a five-second timeout and a later retry if initialization fails. Method signatures and stop behavior were checked against [SDK 57 Speech documentation](https://docs.expo.dev/versions/v57.0.0/sdk/speech/); the initialization-list finding comes from the installed Kotlin source.

2. **Accessibility infrastructure found.** Existing labels, secure password fields, large buttons, reduced-motion props, an accessibility setup screen and saved preferences were present. Voice guidance defaulted to enabled. The visual camera guide and still-image localization already existed. There was no live boundary/blur/stability feed for safe readiness-triggered capture.

3. **Problems found.** Ownerless late callbacks could narrate a previous screen; home/result effects could repeat on context updates. Account forms, OTP and processing lacked consistent voice context. Camera instructions depended on seeing a frame. Capture required a second preview/Analyze action. History lacked combined entry labels and distinct loading/error states. Setup/settings did not apply all exposed preferences; some welcome/profile copy incorrectly described authentication as having no OTP.

4. **Central architecture.** `VoiceGuidanceManager` owns stop/speak, utterance generations, priorities, current ownership, cooldown, settings and replay. `VoiceAssistantService` is now its sole native adapter; it exposes no ownerless speech API. `VoiceGuidanceProvider` connects app state, preferences and routing. `useScreenVoice` returns callbacks bound to one owner, rather than looking up a newer owner when an old callback eventually resolves. Navigation, form and camera copy remains local and deterministic; Gemini is never used for navigation assistance.

5. **Voice owners.** Every focused screen entry creates a fresh `voice-N` owner containing screen and route, with scanId for processing/results and capture. Categories include screen intro, form instruction/error, camera guidance, processing, denomination result, security result and critical warning. CRITICAL outranks RESULT, GUIDANCE, STATUS and INFORMATION. An explicit user replay may interrupt the current utterance.

6. **Previous-screen stop.** App navigation wrappers stop before push/replace/back. Native Back is handled by `beforeRemove`; focus cleanup handles blur and unmount. Tab selection stops when changing tabs, while tapping the current tab retains its usable voice owner. Root pathname changes also invalidate a mismatched owner. Destination narration waits for actual focus and hydrated settings.

7. **Stale queue prevention.** There is no application FIFO. Each accepted message calls native stop immediately and waits for all preceding stop promises, even if they resolve out of order. Generation/owner checks run before scheduling, after native cancellation and after engine initialization. Equal-priority newer guidance replaces older guidance; lower-priority automatic messages cannot interrupt a result/warning. Repeated identical guidance has a three-second cooldown. A meaningful correction change may return immediately. Failed cancellation suppresses new speech; the UI remains usable and a later successful stop can recover.

8. **Scan ownership.** Beginning capture transfers camera voice to a fresh owner carrying the new scanId and invalidates pre-capture callbacks. The original focus cleanup can retire that transferred owner. Processing and result owners each carry scanId. Old scan timers and callbacks cannot speak through the new owner. Recognition transaction IDs, cancellation, final result commits and provider-owned jobs were preserved.

9. **TalkBack coordination.** Controls retain native accessibility labels, roles, hints and states with custom voice off. Field focus stops screen narration; when TalkBack is detected, native input labels/hints handle the field and custom field speech is suppressed. Repeat instruction can explicitly replay that field's safe instruction. Errors receive accessibility focus; results receive initial heading focus once per focused owner. Native TalkBack audio mixing and timing still require physical testing. The manager controls CurrencyAI TTS only, not TalkBack's own speech engine.

10. **Signup.** Introduction identifies signup and asks for a name. Name, email, password and confirmation have instructions on focus, secure-field labels, keyboard next/done actions and refs to advance fields. Actual rules are name 2–80 characters, email syntax, password 8–128 characters and matching confirmation. Only the first actionable validation error is presented. Invalid forms remain submit-accessible so the error can be heard. Navigation to OTP invalidates signup speech. No typed name, email or password is put into custom narration or voice logs.

11. **Login.** Focus announces email and password entry. Email keyboard/autocorrection and secure password hints are configured. Invalid email/missing password are actionable. Safe local messages map known authentication failure codes without narrating arbitrary server text. Late responses cannot speak or navigate from a retired login owner. The existing login/OTP authentication protocol is preserved.

12. **OTP.** Focus announces the six-digit email verification code step; signup/login speech stops first. The code field is labeled, digits are constrained, Verify exposes busy/disabled state, and missing sessions/short codes produce errors. Incorrect, expired, attempt-limit and resend-limit/cooldown failures have safe local messages. Resend announces a new code once. The visible cooldown updates without automatic per-second speech. Resend is guarded against concurrent presses. Custom voice never reads the entered OTP or masked email hint.

13. **Home.** One focused introduction identifies Home and Scan Currency. The primary Scan button and History, How It Works, Settings and Profile actions have meaningful accessible names. Starting a scan retires Home speech before resetting scan state and navigating. Cards are not automatically read. Decorative currency imagery and wave graphics are excluded from touch exploration; voice-off status is shown accurately.

14. **Camera entry.** Instructions say to hold one note in front of the rear camera, keep fingers away from printed parts, and choose hands-free capture or immediate capture. Permission denial has an Allow camera action or Open phone settings for permanent denial. Capture controls wait for `onCameraReady`. The camera preview is rendered only for the current active owner. Successful capture proceeds directly to processing, with no extra Analyze confirmation in the primary path. A captured image retained after interruption still offers Analyze and Retake.

15. **Blind positioning.** A deterministic measured-state selector covers searching, partial visibility, size, horizontal/vertical position, instability, lighting, glare, multiple notes and readiness. It selects one correction and rejects malformed geometry. Unknown note count, blur, lighting, glare, temporal stability or partial visibility cannot imply READY. The existing detector analyzes captured still images, and its confidence-derived `stable` value is not a genuine temporal measurement. Therefore the selector's live directional/READY states are not wired to invented camera events. Current usable guidance is the physical holding instruction, countdown, and actual post-capture quality remediation. Live closed-loop directional guidance remains a separate CV integration requirement.

16. **No visual-frame dependency.** User-facing camera, quality and retake copy no longer asks the user to align with a frame, rectangle, color or flat surface. The existing visual guide geometry stays available for sighted/low-vision use and existing ROI preprocessing; it is hidden from TalkBack. No recognition crop geometry or thresholds were changed.

17. **Capture fallback.** Start hands-free capture gives a five-second user-started countdown. Hold steady is spoken first; countdown ticks provide optional light haptics. Cancel countdown, manual capture, blur, backgrounding, interruption or a retired owner cancel pending timers. Repeated activation replaces the previous countdown. Immediate Capture currency note remains available in both preference modes. `autoCapture` now means which of these actions is primary; it is labeled Hands-free countdown by default. This mode makes no claim that a note has been detected or that blur/stability passed.

18. **Haptics.** Light pulses indicate countdown timing, medium feedback confirms capture, success feedback accompanies successful recognition, warning feedback accompanies a suspicious visual assessment, and error feedback accompanies unsuccessful recognition. All honor the haptics preference and catch native failures. No note-detected or ready pulse is fabricated without a live measured event.

19. **Processing.** Entry says Captured. Analyzing the note. Recovery says Identifying the denomination. Security analysis says Denomination identified. Checking visible security features. Internal technical stage strings are not automatically narrated. Phase changes replace old speech. A single reminder per scan can fire after twenty seconds in the same stage; it is cleared on stage/focus changes. Retired callbacks cannot emit it after a result. A background-completed result is presented from the current processing owner on return, and a blurred subscriber cannot navigate over a different screen.

20. **Denomination result.** Supported results begin with the denomination in rupees; the FAKE path intentionally adds Warning first. Automatic reading uses the focused scan owner, not a render-driven effect. Native initial focus targets the denomination/result heading once. Repeat result reads the current immutable result explicitly, even after a save/error message, followed by the Scan Again action.

21. **REAL.** Existing VISUALLY_CONSISTENT mapping is retained. Voice states denomination, real visual assessment, actual security confidence, concise consistency wording and the automated-assessment disclaimer. The existing UI evidence and disclaimer remain. No mapping or confidence threshold changed.

22. **FAKE.** Existing SUSPICIOUS mapping is retained. Voice begins Warning, states denomination/fake assessment and confidence, includes up to two actual supplied suspicious observations, recommends checking before acceptance and keeps the disclaimer. It uses CRITICAL priority and warning haptics. Reasons are length-bounded; no new reasons are invented.

23. **UNABLE TO VERIFY.** Denomination is retained. Speech says the visible security features could not be verified and suggests rescanning the physical note with better lighting and a steady hold. It does not convert this outcome into technical unavailability or FAKE.

24. **ANALYSIS UNAVAILABLE.** A successful denomination is retained and spoken first, followed by Visual authenticity analysis is currently unavailable. It does not suggest denomination recognition failed. Technical/no-result failures use their corresponding recognition message instead of the no-note message.

25. **INVALID.** No-note scans ask the user to hold one supported note in front of the rear camera and try again. Multiple-note, uncertainty, poor-image and recognition-unavailable outcomes use their own messages. The ₹2000 unsupported policy and analysis gating are preserved. Voice says 2000 rupees is not supported by CurrencyAI.

26. **Scan Again.** Result ownership is retired before scan reset and navigation. The new camera gets a fresh focus owner. Scan other side and Retake similarly stop before replacing the screen. No result utterance is queued behind the new camera instruction. Existing reverse-side recognition behavior remains intact.

27. **History.** Focus announces Scan history without reading every entry. The list refreshes on focus and has accessible Refresh history, loading, empty and retry/error states. Requests abort on blur. Each entry combines actual denomination, human-readable recognition status, recognition confidence and timestamp; mock entries identify themselves as demonstrations. The existing history endpoint does not return visual authenticity, so labels do not fabricate REAL/FAKE from recognition success. Backend history fields were not changed.

28. **Settings.** Setup and Settings share native accessible switches for voice, haptics, larger action text, reduced motion, hands-free default and automatic result reading. Switches expose checked state and hints and have expanded touch areas. Slow/Normal/Fast and existing language buttons expose selected state. The entire screen scrolls at larger font sizes.

29. **Voice preferences.** Guidance works before account creation with the existing default enabled. Saved preferences hydrate before automatic narration. Disabling voice stops pending/current app speech and clears obsolete replay data. Reenabling creates only the current focused screen's introduction. Speech speeds are 0.7, 0.9 and 1.2; previews explicitly use the chosen rate immediately. Existing en-IN, hi-IN and bn-IN selection remains, but the new centralized instructional copy is English. Existing Hindi/Bengali UI translations remain partial; full localized narration is not claimed. No additional voice/network dependency was introduced.

30. **Replay.** Repeat instruction is available throughout welcome, forms, OTP, setup, Home, camera, processing, history, settings, profile and help. It is scoped to the current screen's latest safe instruction. Result uses a dedicated Repeat result action bound to the current result. Explicit replay is available when automatic voice is disabled; it does not reenable unsolicited speech.

31. **Background/interruption.** AppState inactive/background and Android window blur stop speech and invalidate the owner, including notification shade interruptions. Resume gets current-screen context, not an old queue. Countdown ownership is checked independently of timer cleanup. iOS speech uses its separately managed audio session. No device volume or permanent audio configuration is changed. A phone call/media interruption that does not emit an app/window state change is still subject to OS/TTS engine audio behavior and needs device validation; no application backlog exists to replay. These event/session choices were checked against [React Native AppState](https://reactnative.dev/docs/appstate) and [Expo Speech options](https://docs.expo.dev/versions/v57.0.0/sdk/speech/).

32. **Labels and focus.** Shared buttons infer string labels and provide button role/disabled state. Specific labels cover account creation/login, secure fields, OTP Verify/Resend/Change email, camera permission/capture/flash/countdown/cancel, result replay/rescan/Home/save, history refresh and logout. Busy/selected/expanded/checked states are exposed. Navigation header Back uses the existing native navigator. `AccessibilityInfo.sendAccessibilityEvent(ref, 'focus')` is used for errors/results, as documented by [React Native AccessibilityInfo](https://reactnative.dev/docs/accessibilityinfo). Development diagnostics and decorative guides are hidden from the screen reader.

33. **Fonts and motion.** System font scaling remains enabled. Shared action text can be enlarged. Forms, welcome, Home, setup, Settings, profile, help, processing and result allow scrolling; Home descriptions no longer force a single clipped line, and result metadata wraps. Primary buttons are at least 68 layout units high, camera controls 52, OTP links 48, and switches have expanded touch areas. System reduced motion is combined with the app preference and applied to navigation transitions, orb/ring animation, press effects and camera shutter animation. Actual maximum-font rendering and focus order remain device checks.

34. **Regression coverage.** New tests exercise signup-to-OTP interruption; rapid navigation; out-of-order native stop completion; delayed engine readiness; camera-to-processing; processing-to-result; Scan Again; Back/blur/unmount ownership; background/resume; old native callbacks; ten consecutive scan owners; priorities; duplicate/once rules; meaningful correction changes; explicit replay; voice-off/re-enable; rate preview; safe logs; native stop/speak/readiness failures; measured camera states; actual result wording; private auth failures; accurate history labels; and countdown timing, replacement, cancel, stale owners and manual capture. These are automated logic tests, not proof of a physical Android accessibility tree.

35. **TalkBack results.** Physical tests are NOT RUN. ADB successfully started and returned List of devices attached with no entries. This environment therefore could not inspect actual reachability, native focus order, spoken overlap, keyboard entry, permission dialogs or hardware Back on the Vivo. Test matrix for first launch/signup/OTP/login/Home/camera/processing/result/rescan/history/settings is pending. Voice OFF with TalkBack ON and Voice ON with TalkBack OFF are both pending physical trials.

36. **Blind camera trial.** NOT RUN; no connected device or physical note. Code inspection confirmed no safe live readiness feed, which is why no detection-triggered shutter or fabricated positional announcement was introduced. A covered-screen tester must evaluate whether the instructions/countdown alone obtain a usable capture, how many retakes are needed, and whether they need visual assistance. Independent blind usability must be established by that trial before acceptance; live guidance may still be needed if the fallback proves inadequate.

37. **Files changed in this task.** Paths below are relative to `D:\CurrencyAI-codex\CurrencyAI`. Other dirty files already existed from earlier work and were preserved.

    ```text
    src/accessibility/VoiceGuidanceManager.ts
    src/accessibility/VoiceGuidanceProvider.tsx
    src/accessibility/VoiceAssistantService.ts
    src/accessibility/voiceNavigation.ts
    src/accessibility/voiceStrings.ts
    src/accessibility/VoiceControls.tsx
    src/accessibility/AccessibilityPreferences.tsx
    src/accessibility/CameraVoiceStateMachine.ts
    src/accessibility/HandsFreeCountdown.ts
    src/accessibility/authErrorMessage.ts
    src/accessibility/historyLabel.ts
    src/accessibility/haptics.ts
    src/app/_layout.tsx
    src/app/(tabs)/_layout.tsx
    src/app/(tabs)/home.tsx
    src/app/(tabs)/history.tsx
    src/app/(tabs)/settings.tsx
    src/app/(tabs)/profile.tsx
    src/app/auth/welcome.tsx
    src/app/auth/signup.tsx
    src/app/auth/login.tsx
    src/app/auth/otp.tsx
    src/app/auth/accessibility.tsx
    src/app/how-it-works.tsx
    src/app/scan/camera.tsx
    src/app/scan/processing.tsx
    src/app/scan/result.tsx
    src/camera/BanknoteGuidanceService.ts
    src/camera/GuideGeometry.ts
    src/camera/QualityGuidance.ts
    src/components/ui.tsx
    src/contexts/SettingsContext.tsx
    src/i18n/translations.ts
    src/security/SecurityVoiceMessage.ts
    tests/voice-guidance.test.ts
    tests/accessibility-outcomes.test.ts
    tests/hands-free-countdown.test.ts
    tests/guide-quality.test.ts
    tests/production-decision-pipeline.test.ts
    docs/ACCESSIBILITY_VOICE_REPORT.md
    ```

38. **Automated validation.** Mobile: 302 tests passed in 19 files, including 60 new accessibility tests. Existing denomination/security/repeated-scan regressions pass. Typecheck and Expo lint pass. Existing copy assertions were updated for Warning, unsupported-input instructions and physical-note remediation. This task does not change server code, TFLite assets, tensor preprocessing, denomination/fusion thresholds, recovery/security logic or backend retries, so no new server checks were necessary. Git whitespace check passes.

39. **Native rebuild.** No native dependency, config plugin, native directory or app configuration was added or changed by this accessibility task. Reload the existing SDK 57 development build to load the JavaScript changes. Expo Go cannot exercise this project's existing TFLite/native OCR modules. A new development build is needed only if the installed binary lacks those previously added modules or is from an incompatible SDK/runtime; that is an existing build prerequisite, not a new accessibility dependency.

40. **Exact Vivo V20 test commands and steps.** Enable USB debugging on the Vivo, connect USB, unlock it and approve the debugging prompt. In PowerShell, check the device and configure USB forwarding:

    ```powershell
    Set-Location D:\CurrencyAI-codex\CurrencyAI
    & 'E:\Android\Sdk\platform-tools\adb.exe' devices -l
    & 'E:\Android\Sdk\platform-tools\adb.exe' reverse tcp:8081 tcp:8081
    & 'E:\Android\Sdk\platform-tools\adb.exe' reverse tcp:5000 tcp:5000
    ```

    Use one attached device; add `-s YOUR_DEVICE_SERIAL` after `adb.exe` if there is more than one. In another PowerShell terminal, start the existing configured backend. OTP email delivery and Gemini analysis require its existing environment to be configured:

    ```powershell
    Set-Location D:\CurrencyAI-codex\CurrencyAI\SERVER
    npm run dev
    ```

    In the app terminal, use the existing on-device development client over USB. Environment assignments are for this shell session:

    ```powershell
    Set-Location D:\CurrencyAI-codex\CurrencyAI
    $env:EXPO_PUBLIC_API_BASE_URL = 'http://127.0.0.1:5000'
    $env:EXPO_PUBLIC_RECOGNITION_MODE = 'on-device'
    npm run start:dev-client -- --localhost --clear
    ```

    Press `a` in the Expo terminal to open the existing CurrencyAI development client. If a compatible development client is missing, build and install the existing profile:

    ```powershell
    npx eas-cli@latest build --platform android --profile development-device
    ```

    Download/install the resulting APK using the EAS build link. For audio/event evidence, use a separate terminal:

    ```powershell
    & 'E:\Android\Sdk\platform-tools\adb.exe' logcat -v time | Select-String 'CurrencyAI Voice|CurrencyAI ScanLifecycle|CurrencyAI ScanTimeline|CurrencyAI SecurityFlow'
    ```

    Open phone accessibility settings if needed:

    ```powershell
    & 'E:\Android\Sdk\platform-tools\adb.exe' shell am start -a android.settings.ACCESSIBILITY_SETTINGS
    ```

    Turn on TalkBack in the phone's Settings; do not overwrite existing enabled accessibility services using ADB. Use swipe right/left to explore controls and double tap to activate. Follow this acceptance sequence, recording heard audio as well as logs:

    - Log out if necessary, then open Welcome. Hear the welcome context and find Log In, Sign Up and Repeat instruction without sight. Do not clear app data or delete the account to simulate first use.
    - Start signup. Before each introduction finishes, move between fields and then submit to OTP. Try an invalid email, short password and mismatch. Verify only the first actionable error is announced/focused, no user values enter custom voice/logs, and no signup sentence continues in OTP.
    - Enter a deliberately wrong OTP, then a valid code; test expiry and resend cooldown using the existing server rules. Verify that seconds do not produce spoken countdown spam. Complete setup using defaults, and test login plus OTP separately.
    - On Home, open each destination quickly and press Back while speech is running. Repeat instruction must belong only to the current page. Selecting the current tab must leave its replay control working.
    - Open Camera. Test permission denial/approval, immediate Capture, hands-free capture, Cancel countdown, rapid activation and manual capture during countdown. There must be exactly one capture and one result. No visual-frame or flat-surface instruction and no fabricated Note detected/Good signal should be heard in this fallback mode.
    - Cover the screen or close the tester's eyes. Hold a physical ₹500 and then ₹10 note with the long edge horizontal and fingers away from the printing. Use only TalkBack exploration, voice and haptics to start capture. Record whether usable capture is achieved without another person's positioning help; failures/retakes are findings, not passes.
    - During processing, verify Captured/Identifying denomination/Checking visible security features correspond to the actual stages. Press Home, lock/unlock, open the notification shade and test a phone-call interruption. Return to the current step; no abandoned stage or earlier scan may continue speaking.
    - Verify actual REAL, FAKE, UNABLE TO VERIFY and ANALYSIS UNAVAILABLE outcomes when genuinely returned. Do not mark outcomes passed that were never obtained. FAKE needs Warning and warning haptics; unavailable assessment must retain a recognized denomination; ₹2000 must remain unsupported. Use Repeat result, details, Save and Scan Again.
    - Run ten consecutive physical scans. Start Scan Again while a result is speaking. Match each voice log's owner/scanId to that scan; previous result, camera correction and long-wait reminder must never leak into its successor.
    - Open History and navigate entries individually; labels must use actual stored recognition data. Test Refresh and an unavailable backend. Disable custom Voice Guidance: every native control must still be reachable with TalkBack. Reenable it and verify only current-screen context. Test all speech speeds, haptics, reduced motion and hands-free-default controls.
    - Increase phone font size to its largest supported setting and inspect forms, OTP, setup, settings, result and camera controls for clipping/reachability. Repeat with reduced motion enabled in both phone and app.
    - Turn TalkBack OFF with CurrencyAI Voice Guidance ON and repeat the main flow without sight. Record whether the tester can actually locate and activate controls; spoken context alone is not proof that touch exploration works with TalkBack disabled. Log any required assistance. Restore the tester's preferred phone settings afterward.
