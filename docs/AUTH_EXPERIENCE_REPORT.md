# CurrencyAI authentication upgrade

Implemented in the existing Expo 57 / React Native 0.86 app on 3 October 2026. No new app, native library, or recognition implementation was introduced. This report covers this auth task; the workspace also contains earlier recognition and accessibility work.

## 1. Previous auth UI architecture

Welcome, signup, login and OTP were individual Expo Router screens, with duplicated form styles and plain password inputs. AuthContext called the existing API client and stored access tokens in SecureStore. Signup and login required email OTP. There was no forgot-password or reset flow. VoiceGuidanceManager already owned speech by focused route.

## 2. New auth navigation architecture

- Welcome → Create account → Signup OTP → existing accessibility setup → Home.
- Welcome → Log in → Login OTP → Home.
- Log in → Forgot password → Reset OTP → New password → Password updated → Log in.

New routes are `auth/forgot-password`, `auth/reset-otp`, `auth/reset-password`, and `auth/reset-success`. Route files stay small; reusable UI and form logic live outside `src/app`. Navigation uses the existing voice-aware Expo Router wrapper. A reset credential never appears in a route parameter. A direct link to New password without a valid in-memory credential shows a recovery action instead of the password form.

## 3. New design system

Graphite backgrounds, emerald actions, mint details, restrained gold eyebrows, off-white text and quiet dimensional surfaces. Auth screens share AuthLayout, AuthHeader, AuthCard, AuthSteps, AuthField, AuthButton, AuthLink, AuthNotice, AuthRepeat and PasswordGuide. AccountFormScreen shares signup/login behavior; VerifyCodeScreen shares regular/reset OTP behavior.

## 4. Theme/colors/tokens

The existing theme module now exports `authTheme`; there is no new theme provider. Background `#0B1110`, gradient end `#101C17`, surface `#141E1A`, fields `#0D1512`, borders `#34483E`, text `#F2F6F3`, muted text `#B0C2B7`, emerald `#34D399`, mint `#BBF7DA`, gold `#D4BD88`, error text `#FFA6AE`. Shared control height is 56, card radius 22, input radius 14 and hero entrance duration 360 ms. Existing non-auth theme values remain available.

## 5. Pseudo-3D implementation

The welcome illustration is built from RN Views and an existing LinearGradient: a tilted vision card, offset shadow, eye/scanning symbol, restrained orbit lines and a small vision/voice badge. It contains no banknote photo or RBI logo. Decorations are noninteractive and hidden from native accessibility. Forms remain upright and stable. Cards/buttons use supported outset shadows and borders.

## 6. Animations

The hero enters once using opacity and a 12-point translation. Buttons use a short 1.5% scale / 1.5-point depth response on press. No continuous orbit, shimmer, animated blur or field tilting runs. Password guidance and form error updates do not animate layout or move controls.

## 7. Reduced-motion behavior

Auth uses the existing settings, which combine the app preference and system reduced-motion state. Reduced motion makes the hero immediately visible, removes button transforms and disables root-stack transitions. Text, requirements and progress remain visible.

## 8. Sign Up improvements

Visible field labels, Account → Verify → Ready progress, email normalization, field-specific feedback, password show/hide, strength guidance, real policy checklist, confirmation feedback and a synchronous submission lock. Invalid submission announces a deterministic local error and moves focus to the first invalid field after its updated label commits. Successfully sending a code clears password values from the previous form. No legal acknowledgement or invented legal links were added because existing Terms/Privacy pages were not found.

## 9. Email validation

Client and server import the same public policy module. Both trim surrounding whitespace and lowercase email. The shared regex preserves the previous Zod email syntax; conformance tests cover supported and rejected examples. Local validation establishes syntax only, not whether an address belongs to an account or can receive mail. Reset requests return the same generic body shape for known and unknown addresses; unknown addresses receive no unsolicited email.

## 10. Password policy

The existing new-password policy is **8–128 JavaScript string characters** on both client and server. There is no mandatory uppercase, number or symbol requirement. Login retains support for shorter legacy passwords. New signup/reset hashes use Node scrypt, retaining the entire allowed password; existing bcrypt hashes still verify. No existing user passwords were bulk migrated. scrypt uses N=32768, r=8, p=3, a random 16-byte salt and 64-byte key, with bounded memory. This follows one of the configurations in the [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## 11. Password strength implementation

Weak/Fair/Good/Strong is a transparent UI heuristic using length and character variety. It is not an entropy estimate, breach check or additional rejection policy. A password can meet the actual length rule while the guide says Weak. The accessible meter names its strength and explains that it is a guide.

## 12. Password checklist

The checklist shows only actual requirements: at least eight characters and at most 128. Checks use symbols plus text, rather than color alone. A separate sentence recommends a longer, varied password. Custom strength speech is debounced by 1.1 seconds and only occurs for a changed summary while the password field and screen are active. It is suppressed when the screen reader is active. No password value enters app speech.

## 13. Confirm-password behavior

Match/mismatch guidance appears only once confirmation has been entered. Signup validates a touched confirmation field; both signup and reset validate confirmation at submission. The backend also requires reset confirmation to match before a reset grant can be consumed. Show/Hide controls are independently labeled and disabled with the form while a request runs.

## 14. OTP UX

One visible, underlying input handles typing, paste and OS one-time-code autofill hints. Incoming non-digits are removed and the first six digits are retained. Native maxLength no longer truncates a spaced clipboard value before normalization; browser testing confirmed `12 34 56` becomes `123456`. There is an explicit Verify button, a five-minute expiry explanation, masked email, error state, resend status and a Change email action. Wrong-code errors preserve the entered value.

## 15. OTP security

Codes are generated with Node crypto randomInt and stored as an HMAC bound to challenge ID using the server-only auth secret. Challenges expire after five minutes, allow five wrong attempts and are consumed once. No endpoint returns an OTP. SMTP/API diagnostics never log passwords, reset credentials or OTPs. Existing secrets remain in backend configuration.

## 16. Resend/cooldown behavior

The API enforces a 60-second cooldown and three resends. Resend rotates the code, explicitly excluding the previous value, resets its expiry/attempt allowance and leaves the previous value unusable. An in-flight lock prevents concurrent resend requests from bypassing those limits. The UI uses an absolute deadline so its countdown catches up after backgrounding; it disables Resend while waiting or submitting, and gives visible success feedback. The changing countdown is visual; it is not narrated every second. Reset creation additionally has a persistent per-email limit of five requests/hour, a 60-second request cooldown and an in-flight request lock. IP gates supplement those checks.

## 17. Login redesign

Login shares the same labeled fields, visibility control, form surface, button states, validation, keyboard progression and error focus as signup. It now includes Forgot password and Create account navigation. A correct password still starts an email OTP challenge; it does not create an authenticated session by itself.

## 18. Forgot Password implementation

Email submission calls AuthContext → apiRequest → `/auth/password/forgot`. The success screen says “If an account exists for this email, a reset code has been sent.” Known/unknown requests return identical fields and status in normal operation. Missing SMTP configuration produces a real 503 for both instead of a fabricated success. Ordinary fast paths have a 1.5-second minimum response duration. **This does not guarantee constant timing for slow SMTP or recipient-specific delivery failures**; production timing behavior remains an operational verification item. Generic copy alone is not claimed to eliminate every enumeration side channel.

## 19. Password reset flow

Reset OTP verification returns a random 256-bit opaque reset credential, valid for five minutes. Only its SHA-256 digest is stored on the server. AuthContext keeps the credential in memory, with a capped lifetime; it is cleared on navigation away from New password, a new reset request, logout or successful reset. Password hashing happens before an SQLite transaction that rechecks grant validity, consumes all outstanding grants for that user, updates the password, increments session version, and invalidates pending reset/login challenges. Concurrent completion permits only one success. The app shows a success acknowledgement and requires a fresh login with login OTP; reset never automatically logs in. The success route also requires an in-memory completion flag set after a successful API response, so a direct link cannot fabricate a password-update claim.

## 20. OTP purpose isolation

Signup, login and password reset have distinct purposes checked before consumption. Reset challenges have a separate table, preserving the old signup/login schema and data. Tests ensure each code fails at the other verification endpoints. Reset credentials are opaque, not access JWTs, and cannot authorize `/auth/me`. Access JWTs must have purpose `access` and the user's current session version. Legacy access JWTs without a version remain valid at version zero, until a password reset revokes them.

## 21. Backend routes/services changed

Added `POST /auth/password/forgot`, `POST /auth/password/verify-otp`, and `POST /auth/password/reset`. Existing signup/login verification and resend routes were reused. Added passwordResetService, passwordHash, publicAuthPolicy and authRateLimit. Extended OTP/email repositories and services. Additive migrations introduce `users.token_version`, password_reset_challenges and password_reset_grants. `npm start` now targets the actual compiled entry, `dist/src/server.js`. Recognition handlers and their decision rules were not changed by this task.

## 22. Voice integration

All new auth routes use useScreenVoice and the existing route ownership manager. Field guidance, deterministic errors, resend confirmation and success intros stay bound to the current screen. Async form work receives an AbortSignal and is aborted when voice ownership changes or the screen unmounts; late UI completions recheck ownership. Navigation stops current speech through voiceRouter. Validation-directed focus suppresses the field intro that would otherwise interrupt the error. Passwords, OTP values and reset credentials are not interpolated into narration. Review also fixed Android-only AppState focus/blur subscriptions so they are not installed on iOS/web.

## 23. TalkBack improvements

Labels remain visible; fields include errors in their accessible names. Buttons expose role, busy, disabled and visibility state. Controls are at least 48 points; fields/visibility controls are 56 and primary actions can grow to 64 with the existing preference. Error notices include text and an icon; password requirements include symbols and text. Decorations cannot steal focus. Repeat guidance is now a quiet text action in auth, while remaining a full touch target. Native TalkBack behavior is **pending device testing**; DOM labels and manager unit tests are not presented as TalkBack proof.

## 24. Keyboard/autofill behavior

Safe-area layout, KeyboardAvoidingView and a vertically scrolling form preserve access to actions with the keyboard open. Name → Email → Password → Confirm uses Next; Done validates and submits only acceptable input. Login uses Email → Password. Fields use name/email, current-password/new-password and one-time-code hints. Password fields disable correction/capitalization. Email uses the email keyboard, and OTP the number pad. Native autofill and keyboard overlap on Vivo/iOS remain manual checks.

## 25. Error/loading/success states

Busy actions show a spinner and operation-specific text, disable fields/buttons, and use a synchronous lock against rapid duplicate presses. Invalid fields show actionable text; deterministic local errors avoid reading remote error bodies aloud. Network, timeout, invalid credentials, duplicate email, wrong/expired OTP, resend/rate limits, SMTP unavailability and expired reset credentials have safe messages. Resend gives inline success, verification navigates to the next stage, and reset has its own explicit acknowledgement screen. Existing login/signup OTP error tests remain passing.

## 26. Responsive Android/iOS behavior

The shared container is fluid up to 480 points and vertically scrollable. Browser checks at 320, 390 and 768-pixel widths found no horizontal overflow in inputs/buttons. Text uses native font scaling without a restrictive maximum multiplier; the existing large-text preference also increases headings, labels, inputs and primary actions. These are shared RN components using Expo-compatible APIs, rather than an iOS-only surface. Actual maximum font sizes, orientation, keyboard overlap and VoiceOver/TalkBack require the manual checks below.

## 27. Vivo V20 performance considerations

No new native dependency, shader, asset download, 3D renderer or continuous animation. The hero uses a small number of native shapes and a one-time transform/opacity entrance. Auth surfaces use simple fills and borders instead of live blur. Scrolling forms have a small fixed number of controls. Recognition/TFLite/OCR/Gemini work remains outside auth rendering. ADB found no connected phone; frame pacing, keyboard responsiveness, battery impact and native speech cannot be certified here.

## 28. Tests added

- Mobile: 20 tests for normalized email, invalid/supported email syntax, shared length policy, first-error order, confirmation, legacy login, strength-policy separation, duplicate submission locking and reset credential expiry/discard.
- Backend: 23 tests for reset request privacy, malformed inputs, concurrent request limits, persistent email limits, code hash storage, wrong/exhausted/expired OTPs, all purpose crossings, expired/one-use grants, concurrent completion, confirmation/length validation before consumption, session/login-challenge revocation, new-password login OTP, resend limits, SMTP unavailability, long Unicode password suffixes, bcrypt compatibility, email conformance and IP throttling.
- Existing recognition route fixtures now seed their signed user in the database, matching the real session-revocation check. Existing recognition behavior assertions remain intact.
- Browser: landing/signup/login/recovery navigation; visible labels and errors; first-invalid-field focus; visibility toggling; spaced OTP paste; missing reset-session recovery; narrow and tablet width checks. Preview uses actual auth components with an isolated Expo Router context, because the full mobile app imports native scanner modules unsupported by web. It does not simulate successful authentication.

## 29. Mobile/server test counts and checks

| Check                           | Result                                                 |
| ------------------------------- | ------------------------------------------------------ |
| Mobile typecheck                | Passed                                                 |
| Mobile lint                     | Passed, zero warnings                                  |
| Mobile tests                    | 322 passed in 20 files                                 |
| Server typecheck                | Passed                                                 |
| Server lint                     | Passed, zero warnings                                  |
| Server tests                    | 89 passed in 7 files                                   |
| Server build                    | Passed; emitted entry confirmed                        |
| Android Metro bundle            | Passed; actual app bundle generated (11,744,209 bytes) |
| iOS Metro bundle                | Passed; actual app bundle generated (11,348,995 bytes) |
| Vivo/native accessibility tests | Not run: no device attached                            |

The backend suite uses an in-memory database and explicit empty SMTP environment values so it cannot inherit real delivery credentials. Mail is captured through the test-only adapter. The Android bundle check establishes JS/asset bundling, not installation, native compilation or physical-device behavior.

## 30. Files changed for this auth task

- UI: `src/theme/index.ts`; `src/components/auth/{AuthUI,AccountFormScreen,VerifyCodeScreen}.tsx`; `src/auth/{validation,useAuthForm,ResetCredential}`; `src/contexts/AuthContext.tsx`; `src/app/_layout.tsx`; existing welcome/signup/login/otp routes and four new recovery routes.
- Accessibility: `src/accessibility/{VoiceGuidanceProvider,voiceStrings,voiceNavigation,authErrorMessage}`.
- API: `SERVER/src/config/{database,publicAuthPolicy}.ts`; `SERVER/src/middleware/authRateLimit.ts`; `SERVER/src/routes/authRoutes.ts`; `SERVER/src/validators/auth.ts`; `SERVER/src/repositories/{userRepository,otpRepository}.ts`; `SERVER/src/services/{authService,otpService,emailService,passwordResetService,passwordHash}.ts`; `SERVER/package.json`.
- Verification: `tests/auth-validation.test.ts`; `SERVER/tests/{password-reset,auth-rate-limit}.test.ts`; `SERVER/tests/fixtures/accessToken.ts`; fixture updates in denomination/gemini-reliability/repeated-analysis tests; `SERVER/vitest.config.ts`; `scripts/{auth-preview.tsx,serve-auth-preview.mjs}`; this report and auth preview PNGs.

## 31. Dependencies added/removed

None. Uses the existing React Native, Expo LinearGradient, Reanimated, SecureStore, Haptics, Router, SQLite, nodemailer, Zod and bcrypt packages, plus Node's built-in crypto. No user credentials or external design assets were fetched.

## 32. Whether native Android rebuild is required

This auth change adds no native module/config change, so it does not itself require rebuilding an otherwise compatible existing development client. Reload the JS bundle. CurrencyAI still needs its existing development build for native TFLite/OCR; Expo Go is not sufficient. Deploy/restart the updated backend so the new routes and additive migrations exist. Use `npm run build` then `npm start`, or `npm run dev`, from SERVER. Before deploying behind a reverse proxy, configure trusted client IP handling and verify rate-limit behavior; the in-memory IP limiter is process-local, while reset email limits live in SQLite.

## 33. Exact Vivo V20 retest steps

1. Start the updated backend, confirm `/health`, and verify SMTP readiness with a test account you control. Keep backend secrets in SERVER. Start the mobile app using `npm run start:dev-client`, open the existing compatible dev build on Vivo V20, and confirm the configured API address is reachable from that phone.
2. With TalkBack off and custom voice on, open Welcome. Confirm one introduction, readable branding and both actions. Navigate rapidly Welcome → Signup → Login → Forgot password; previous-screen instructions must stop. Test Repeat voice instructions on each route.
3. Submit empty Signup. Confirm name focus and a single actionable error. Try an invalid email, fewer than eight password characters, and a mismatching confirmation. Confirm visible errors, checklist/strength distinctions and no spoken secret. Toggle Show/Hide on both password fields. A valid eight-character lowercase password must not be rejected for missing numbers/symbols.
4. Enter valid signup data and press Create account repeatedly. Confirm one request/code, busy feedback and no duplicate navigation. Verify a wrong code, paste the correct six digits, and finish through the existing accessibility setup. Revisit duplicate email signup; it should offer Log in guidance.
5. Log out and test wrong-password login: no OTP should be sent. Log in correctly, verify login OTP, test a wrong code and an expired code (wait over five minutes). Check that errors preserve input. Attempt early Resend; it stays unavailable. After cooldown resend and verify the previous code fails. Repeat through the three-resend limit.
6. From Login choose Forgot password. Test an invalid email, a known controlled address and an unused address. Both valid addresses must show the same generic confirmation, with no email sent to the unused address. An immediate second request must be limited. Verify one wrong reset code, then the valid code, and confirm only the new-password form becomes available.
7. Test mismatched/new short passwords; the grant must remain usable. Enter a valid new password, press Update repeatedly, confirm one completion and the Password updated screen. Choose Back to log in. Old password must fail; new password must still require login OTP. Any prior device/session token must be rejected on its next authenticated API call.
8. Start another reset and wait over five minutes after verification; submission must require a new code. Navigate away from New password and return directly; the discarded credential must not permit reset. Restart the app or open the reset route directly; it must offer Request a new reset code. Use isolated backend tests, not real cross-flow OTPs, to verify purpose isolation.
9. Toggle airplane mode during each request and again after it starts. Confirm safe failure text, recovered buttons, no late success/navigation after leaving the route, and a successful retry once connectivity returns. Test SMTP failure in a controlled backend environment; it must report unavailable rather than claim a code was sent.
10. Turn TalkBack on while custom voice stays on. Traverse labels, fields, Show/Hide, Verify, Resend, navigation and Repeat. Confirm focus order, one actionable error, no spoken password/OTP by app guidance, readable progress, and no countdown announcements each second. Repeat with custom voice off, then TalkBack off/custom voice on.
11. Set maximum system font/display sizes plus app large-text/extra-large-controls. Open every auth screen in portrait and landscape, focus every field, use Next/Done, scroll to the submit action with the keyboard open, and check clipping/overlap. Exercise email/password-manager autofill and clipboard OTP paste. Test equivalent keyboard/autofill and VoiceOver behavior on iOS.
12. Enable system Reduce Motion and app reduced motion independently. Hero/button/route motion should stop while controls remain usable. Background the app, open the notification shade, switch to mail and back, and verify stale narration never resumes from a previous route. Assess animation/typing/scroll frame pacing on the Vivo.
13. Finally run ten consecutive currency scans, including ₹10 and ₹500. Verify denomination/security outcomes, repeated scans, History and Settings behave as before. Auth changes do not replace physical recognition validation.

Browser preview: [Welcome](auth-welcome-preview.png), [Signup](auth-signup-preview.png). These images are browser renderings of the actual components, not device screenshots.
