export type WebVoiceRoute = '/scan' | '/dashboard' | '/history' | '/profile' | '/settings' | '/customer-care';
export type WebVoiceAction =
  | 'capture' | 'hands-free-capture' | 'cancel-countdown' | 'analyze' | 'retake' | 'toggle-flash' | 'allow-camera'
  | 'refresh-history' | 'request-delete-history' | 'confirm-delete-history' | 'cancel-delete-history'
  | 'send-question' | 'create-support-ticket' | 'read-screen' | 'go-back'
  | 'enable-voice-guidance' | 'disable-voice-guidance' | 'set-language-english' | 'set-language-hindi' | 'set-language-bengali';
export type WebVoiceIntent = { type: 'navigate'; route: WebVoiceRoute } | { type: 'action'; action: WebVoiceAction };

let queuedAction: WebVoiceAction | null = null;
export function queueWebVoiceAction(action: WebVoiceAction) { queuedAction = action; }
export function consumeWebVoiceAction() {
  const action = queuedAction;
  queuedAction = null;
  return action;
}

export function routeForVoiceAction(action: WebVoiceAction): WebVoiceRoute | null {
  if (['capture', 'hands-free-capture', 'cancel-countdown', 'analyze', 'retake', 'toggle-flash', 'allow-camera'].includes(action)) return '/scan';
  if (['refresh-history', 'request-delete-history', 'confirm-delete-history', 'cancel-delete-history'].includes(action)) return '/history';
  if (action === 'send-question' || action === 'create-support-ticket') return '/customer-care';
  return null;
}

export function normalizeWebVoiceTranscript(transcript: string) {
  return transcript.normalize('NFC').toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:hey|hello)\s+)?(?:currency\s*ai\s+)?/, '')
    .replace(/^(?:please\s+)?(?:can you\s+|could you\s+|i want to\s+|i need to\s+|help me\s+)?/, '')
    .replace(/^(?:open|go to|navigate to|take me to|show me|start|begin|please)\s+/, '')
    .replace(/\s+(?:please|now|for me|page|screen)\s*$/g, '')
    .trim();
}

function matches(command: string, patterns: readonly string[]) {
  return patterns.some((pattern) => {
    const normalizedPattern = normalizeWebVoiceTranscript(pattern);
    return command === normalizedPattern || command.startsWith(`${normalizedPattern} `);
  });
}

const routes: Array<[WebVoiceRoute, readonly string[]]> = [
  ['/scan', ['scan', 'scan currency', 'scan a note', 'scan note', 'currency scanner', 'scanner', 'camera', 'करेंसी स्कैन', 'करेंसी स्कैन करें', 'नोट स्कैन करें', 'कैमरा खोलें', 'কারেন্সি স্ক্যান', 'কারেন্সি স্ক্যান করুন', 'নোট স্ক্যান করুন', 'ক্যামেরা খুলুন']],
  ['/dashboard', ['home', 'home page', 'dashboard', 'main page', 'होम', 'डैशबोर्ड', 'হোম', 'ড্যাশবোর্ড']],
  ['/history', ['history', 'scan history', 'my scans', 'इतिहास', 'स्कैन इतिहास', 'ইতিহাস', 'স্ক্যানের ইতিহাস']],
  ['/profile', ['profile', 'my profile', 'account', 'प्रोफ़ाइल', 'मेरा खाता', 'প্রোফাইল', 'অ্যাকাউন্ট']],
  ['/settings', ['settings', 'accessibility settings', 'voice settings', 'सेटिंग', 'सेटिंग्स', 'সেটিংস', 'ভয়েস সেটিংস']],
  ['/customer-care', ['customer care', 'customer support', 'help', 'help and support', 'support', 'सहायता', 'ग्राहक सहायता', 'কাস্টমার কেয়ার', 'গ্রাহক সহায়তা', 'সাহায্য']],
];

const actions: Array<[WebVoiceAction, readonly string[]]> = [
  ['capture', ['capture', 'capture note', 'take photo', 'take a photo', 'take picture', 'take a picture', 'click photo', 'snap', 'फोटो लें', 'नोट की फोटो लें', 'ছবি তুলুন', 'নোটের ছবি তুলুন']],
  ['hands-free-capture', ['hands free capture', 'start countdown', 'timer capture', 'हैंड्स फ्री कैप्चर', 'কাউন্টডাউন শুরু করুন']],
  ['cancel-countdown', ['cancel countdown', 'stop countdown', 'cancel timer', 'काउंटडाउन रद्द करें', 'কাউন্টডাউন বাতিল করুন']],
  ['analyze', ['analyze', 'analyze note', 'analyze image', 'check this note', 'use this photo', 'जाँचें', 'विश्लेषण करें', 'বিশ্লেষণ করুন', 'নোট পরীক্ষা করুন']],
  ['retake', ['retake', 'retake photo', 'take again', 'try again', 'फिर से लें', 'আবার তুলুন']],
  ['toggle-flash', ['flash on', 'turn on flash', 'flash off', 'turn off flash', 'toggle flash', 'फ्लैश चालू करें', 'फ্ল্যাশ চালু করুন', 'ফ্ল্যাশ বন্ধ করুন']],
  ['allow-camera', ['allow camera', 'enable camera', 'कैमरा अनुमति दें', 'ক্যামেরার অনুমতি দিন']],
  ['refresh-history', ['refresh history', 'reload history', 'इतिहास रीफ्रेश करें', 'ইতিহাস রিফ্রেশ করুন']],
  ['request-delete-history', ['delete history', 'clear history', 'delete scan history', 'इतिहास मिटाएँ', 'স্ক্যানের ইতিহাস মুছুন', 'ইতিহাস মুছুন']],
  ['confirm-delete-history', ['confirm delete all scans', 'confirm clear history', 'yes delete history', 'हाँ इतिहास मिटाएँ', 'মুছুন নিশ্চিত করুন']],
  ['cancel-delete-history', ['keep my history', 'cancel delete history', 'no keep history', 'इतिहास रखें', 'ইতিহাস মুছবেন না']],
  ['send-question', ['send question', 'send my question', 'ask customer care', 'प्रश्न भेजें', 'সাপোর্টে প্রশ্ন পাঠান']],
  ['create-support-ticket', ['create support case', 'create support ticket', 'send support ticket', 'सहायता टिकट बनाएँ', 'সাপোর্ট টিকিট তৈরি করুন']],
  ['read-screen', ['read screen', 'repeat instructions', 'repeat that', 'say that again', 'दिशा निर्देश दोहराएँ', 'আবার বলুন', 'পর্দার লেখা পড়ুন']],
  ['go-back', ['go back', 'back', 'previous page', 'वापस जाएँ', 'ফিরে যান']],
  ['enable-voice-guidance', ['turn on voice guidance', 'enable voice guidance', 'voice on', 'वॉइस चालू करें', 'ভয়েস চালু করুন']],
  ['disable-voice-guidance', ['turn off voice guidance', 'disable voice guidance', 'voice off', 'वॉइस बंद करें', 'ভয়েস বন্ধ করুন']],
  ['set-language-english', ['speak English', 'set language English', 'अंग्रेज़ी में बोलें', 'ইংরেজিতে বলুন']],
  ['set-language-hindi', ['speak Hindi', 'set language Hindi', 'हिंदी में बोलें', 'हিন্দিতে বলুন']],
  ['set-language-bengali', ['speak Bengali', 'set language Bengali', 'बंगाली में बोलें', 'বাংলায় বলুন']],
];

export function parseWebVoiceIntent(transcript: string): WebVoiceIntent | null {
  const command = normalizeWebVoiceTranscript(transcript);
  if (!command || /^(?:dont|do not|never|मत|नहीं|নয়|করবেন না|করো না|না)(?:\s|$)/u.test(command)) return null;
  for (const [action, patterns] of actions) if (matches(command, patterns)) return { type: 'action', action };
  for (const [route, patterns] of routes) if (matches(command, patterns)) return { type: 'navigate', route };
  return null;
}

/** Backward-compatible navigation parser for existing callers. */
export function parseWebVoiceCommand(transcript: string): WebVoiceRoute | null {
  const intent = parseWebVoiceIntent(transcript);
  return intent?.type === 'navigate' ? intent.route : null;
}
