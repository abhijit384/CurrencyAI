export const voiceStrings = {
  welcome:
    'Welcome to CurrencyAI. I can help you identify supported Indian currency notes using your camera. I will guide you by voice. Choose Log In if you have an account, or Sign Up to create one.',
  signup: 'Sign up. First, enter your name.',
  name: 'Enter your name for your CurrencyAI account.',
  email: 'Now enter your email address. We will send a verification code to this address.',
  password: 'Now create your password. Use between eight and one hundred twenty eight characters.',
  confirm: 'Re-enter your password to confirm it.',
  login: 'Log in. Enter your email address and password.',
  loginPassword: 'Enter your password. This is a secure text field.',
  forgotPassword: 'Forgot password. Enter your account email to request a reset code.',
  resetOtp:
    'Password recovery. If an account exists for the email, a reset code has been sent. Enter the six digit code. You can resend when the waiting period ends.',
  resetPassword:
    'Create your new password. Use eight to one hundred twenty eight characters, then re-enter it to confirm.',
  resetSuccess: 'Your password has been updated. Log in with your new password to continue.',
  otp: 'Verification code sent. Enter the six digit code sent to your email. You can resend the code when the waiting period ends.',
  accessibility:
    'Accessibility settings. Choose whether you want spoken guidance. Adjust speech speed, haptics and motion preferences, or continue to Home.',
  profileCompletion:
    'One required step before using CurrencyAI. Add your Indian mobile number and date of birth. We do not send phone verification codes. Only the information missing from your profile is requested.',
  home: 'CurrencyAI Home. Choose Scan Currency to identify a note. With TalkBack, double tap to activate a control.',
  camera:
    'Currency scanner ready. Hold one currency note in front of the rear camera. Keep fingers away from the printed parts. Choose Start hands-free capture for a five second countdown, or Capture currency note to take a picture now.',
  otherSide:
    'Turn the same note over and hold it in front of the rear camera. Choose Start hands-free capture or Capture currency note.',
  cameraPermission:
    'Camera access is needed to scan a note. Choose Allow camera access, then approve the phone permission. If access was denied permanently, choose Open phone settings.',
  countdown: 'Hold steady. Capture in five seconds.',
  capture: 'Capturing the note. Hold steady.',
  processing: 'Captured. Analyzing the note.',
  recovery: 'Identifying the denomination.',
  security: 'Denomination identified. Checking visible security features.',
  stillProcessing: 'Analysis is still in progress.',
  nextScan: 'Choose Scan Again to check another note. With TalkBack, double tap to activate it.',
  history:
    'Scan history. Explore previous scans individually. Choose Refresh history to update this list.',
  settings:
    'Settings. Adjust voice guidance, speech speed, haptics, motion preferences and capture mode.',
  profile: 'Profile. Account information is available here. Choose Log out to sign out.',
    customerCare: 'CurrencyAI customer care. Type a question or choose Speak your question. Replies are spoken when voice guidance is on. If the assistants cannot resolve your issue, scroll down to review and create a customer care ticket.',
  help: 'How to scan. Hold one note in front of the rear camera, with its long edge horizontal. Keep your fingers away from the printed parts. Use good lighting. Choose hands-free capture and hold steady during the countdown. You can repeat instructions and scan again.',
} as const;
