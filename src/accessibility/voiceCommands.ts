export type VoiceCommandRoute =
  | '/scan/camera'
  | '/(tabs)/home'
  | '/(tabs)/history'
  | '/(tabs)/profile'
  | '/(tabs)/settings'
  | '/customer-care'
  | '/how-it-works'
  | '/about';

export type VoiceAction =
  | 'capture'
  | 'hands-free-capture'
  | 'cancel-countdown'
  | 'analyze'
  | 'retake'
  | 'toggle-flash'
  | 'allow-camera'
  | 'refresh-history'
  | 'request-delete-history'
  | 'confirm-delete-history'
  | 'cancel-delete-history'
  | 'send-question'
  | 'create-support-ticket'
  | 'enable-voice-guidance'
  | 'disable-voice-guidance'
  | 'set-language-english'
  | 'set-language-hindi'
  | 'set-language-bengali'
  | 'read-screen'
  | 'go-back';

export type VoiceCommandIntent =
  | { type: 'navigate'; route: VoiceCommandRoute }
  | { type: 'action'; action: VoiceAction };

export function normalizeVoiceTranscript(transcript: string) {
  return transcript
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:hey|hello)\s+)?(?:currency\s*ai\s+)?/, '')
    .replace(/^(?:please\s+)?(?:can you\s+|could you\s+|i want to\s+|i need to\s+|help me\s+)?/, '')
    .replace(/^(?:open|go to|navigate to|take me to|show me|start|begin|do|please)\s+/, '')
    .replace(/\s+(?:please|now|for me|page|screen)\s*$/g, '')
    .trim();
}

function matches(command: string, patterns: readonly string[]) {
  return patterns.some((pattern) => {
    const normalizedPattern = normalizeVoiceTranscript(pattern);
    return command === normalizedPattern || command.startsWith(`${normalizedPattern} `);
  });
}

const routes: Array<[VoiceCommandRoute, readonly string[]]> = [
  ['/scan/camera', [
    'scan', 'scan currency', 'scan a currency', 'scan currency note', 'scan a note', 'scan note',
    'scan banknote', 'currency scan', 'currency scanner', 'scanner', 'start scan', 'start scanning',
    'begin scan', 'open camera', 'करेंसी स्कैन', 'करेंसी स्कैन करें', 'नोट स्कैन', 'नोट स्कैन करें',
    'स्कैन शुरू करें', 'कैमरा खोलें', 'কারেন্সি স্ক্যান', 'কারেন্সি স্ক্যান করুন', 'নোট স্ক্যান করুন',
    'স্ক্যান শুরু করুন', 'ক্যামেরা খুলুন',
  ]],
  ['/(tabs)/home', ['home', 'home page', 'dashboard', 'main page', 'होम', 'होम पेज', 'ড্যাশবোর্ড', 'হোম']],
  ['/(tabs)/history', ['history', 'scan history', 'my scans', 'previous scans', 'इतिहास', 'स्कैन इतिहास', 'ইতিহাস', 'স্ক্যানের ইতিহাস']],
  ['/(tabs)/profile', ['profile', 'my profile', 'account', 'my account', 'प्रोफ़ाइल', 'मेरा प्रोफ़ाइल', 'অ্যাকাউন্ট', 'প্রোফাইল']],
  ['/(tabs)/settings', ['settings', 'accessibility settings', 'voice settings', 'सेटिंग', 'सेटिंग्स', 'सुलभता सेटिंग्स', 'সেটিংস', 'অ্যাক্সেসিবিলিটি সেটিংস']],
  ['/customer-care', ['customer care', 'customer support', 'help', 'help and support', 'support', 'सहायता', 'ग्राहक सहायता', 'कस्टमर केयर', 'সাহায্য', 'গ্রাহক সহায়তা', 'কাস্টমার কেয়ার']],
  ['/how-it-works', ['how it works', 'how to scan', 'scan instructions', 'यह कैसे काम करता है', 'स्कैन कैसे करें', 'কীভাবে কাজ করে', 'কীভাবে স্ক্যান করব']],
  ['/about', ['about', 'about currencyai', 'ऐप के बारे में', 'करेंसी एआई के बारे में', 'অ্যাপ সম্পর্কে', 'কারেন্সি এআই সম্পর্কে']],
];

const actions: Array<[VoiceAction, readonly string[]]> = [
  ['capture', [
    'capture', 'capture note', 'capture currency note', 'take photo', 'take a photo', 'take picture',
    'take a picture', 'click photo', 'click a photo', 'snap', 'click', 'फोटो लें', 'नोट की फोटो लें',
    'तस्वीर लें', 'फोटो खींचें', 'ছবি তুলুন', 'নোটের ছবি তুলুন', 'একটা ছবি তুলুন',
  ]],
  ['hands-free-capture', ['hands free capture', 'start hands free capture', 'start countdown', 'timer capture', 'हैंड्स फ्री कैप्चर', 'काउंटडाउन शुरू करें', 'হ্যান্ডস ফ্রি ক্যাপচার', 'কাউন্টডাউন শুরু করুন']],
  ['cancel-countdown', ['cancel countdown', 'stop countdown', 'cancel timer', 'काउंटडाउन रद्द करें', 'टाइमर रोकें', 'কাউন্টডাউন বাতিল করুন', 'টাইমার বন্ধ করুন']],
  ['analyze', ['analyze', 'analyze note', 'analyze image', 'check this note', 'use this photo', 'process image', 'जाँचें', 'विश्लेषण करें', 'इस नोट को जाँचें', 'বিশ্লেষণ করুন', 'এই নোটটি পরীক্ষা করুন']],
  ['retake', ['retake', 'retake photo', 'take again', 'try again', 'फिर से लें', 'दोबारा लें', 'আবার তুলুন', 'আবার চেষ্টা করুন']],
  ['toggle-flash', ['flash on', 'turn on flash', 'flash off', 'turn off flash', 'toggle flash', 'फ्लैश चालू करें', 'फ्लैश बंद करें', 'ফ্ল্যাশ চালু করুন', 'ফ্ল্যাশ বন্ধ করুন']],
  ['allow-camera', ['allow camera', 'enable camera', 'कैमरा अनुमति दें', 'कैमरा चालू करें', 'ক্যামেরার অনুমতি দিন', 'ক্যামেরা চালু করুন']],
  ['refresh-history', ['refresh history', 'reload history', 'इतिहास रीफ्रेश करें', 'इतिहास अपडेट करें', 'ইতিহাস রিফ্রেশ করুন', 'ইতিহাস আপডেট করুন']],
  ['request-delete-history', ['delete history', 'clear history', 'delete scan history', 'इतिहास मिटाएँ', 'इतिहास हटाएँ', 'স্ক্যানের ইতিহাস মুছুন', 'ইতিহাস মুছুন']],
  ['confirm-delete-history', ['confirm delete all scans', 'confirm clear history', 'yes delete history', 'हाँ इतिहास मिटाएँ', 'ডিলিট নিশ্চিত করুন']],
  ['cancel-delete-history', ['keep my history', 'cancel delete history', 'no keep history', 'इतिहास रखें', 'মুছবেন না']],
  ['send-question', ['send question', 'send my question', 'ask customer care', 'प्रश्न भेजें', 'सवाल भेजें', 'প্রশ্ন পাঠান']],
  ['create-support-ticket', ['create support case', 'create support ticket', 'send support ticket', 'सहायता टिकट बनाएँ', 'टिकट भेजें', 'সাপোর্ট টিকিট তৈরি করুন', 'টিকিট পাঠান']],
  ['enable-voice-guidance', ['turn on voice guidance', 'enable voice guidance', 'voice on', 'start voice guidance', 'आवाज़ चालू करें', 'वॉइस चालू करें', 'आवाज चालू करो', 'ভয়েস চালু করুন', 'ভয়েস নির্দেশনা চালু করুন']],
  ['disable-voice-guidance', ['turn off voice guidance', 'disable voice guidance', 'voice off', 'stop voice guidance', 'आवाज़ बंद करें', 'वॉइस बंद करें', 'ভয়েস বন্ধ করুন', 'ভয়েস নির্দেশনা বন্ধ করুন']],
  ['set-language-english', ['speak English', 'set language English', 'अंग्रेज़ी में बोलें', 'इंग्लिश बोलें', 'ইংরেজিতে বলুন']],
  ['set-language-hindi', ['speak Hindi', 'set language Hindi', 'हिंदी में बोलें', 'हिन्दी में बोलें', 'हिंदी भाषा']],
  ['set-language-bengali', ['speak Bengali', 'set language Bengali', 'बंगाली में बोलें', 'বাংলায় বলুন', 'বাংলা ভাষা']],
  ['read-screen', ['read screen', 'repeat instructions', 'repeat that', 'say that again', 'दिशा निर्देश दोहराएँ', 'फिर से सुनाएँ', 'আবার বলুন', 'নির্দেশ আবার বলুন']],
  ['go-back', ['go back', 'back', 'previous page', 'वापस जाएँ', 'पीछे जाएँ', 'ফিরে যান', 'পেছনে যান']],
];

export function parseVoiceIntent(transcript: string): VoiceCommandIntent | null {
  const command = normalizeVoiceTranscript(transcript);
  if (!command || /^(?:dont|do not|never|मत|नहीं|नही|मत करो|করবেন না|করো না|না)(?:\s|$)/u.test(command)) return null;
  for (const [action, patterns] of actions) {
    if (matches(command, patterns)) return { type: 'action', action };
  }
  for (const [route, patterns] of routes) {
    if (matches(command, patterns)) return { type: 'navigate', route };
  }
  return null;
}

/** Backward-compatible navigation-only parser. */
export function parseVoiceCommand(transcript: string): VoiceCommandRoute | null {
  const intent = parseVoiceIntent(transcript);
  return intent?.type === 'navigate' ? intent.route : null;
}
