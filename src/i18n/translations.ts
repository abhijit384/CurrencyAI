export type Language = 'en' | 'hi' | 'bn';

const en = {
  appName: 'CurrencyAI',
  tagline: 'Your voice-first currency assistant.',
  scanCurrency: 'SCAN CURRENCY',
  history: 'History', howItWorks: 'How It Works', settings: 'Settings', profile: 'Profile',
  homeAnnouncement: 'You are on the Home screen. Tap Scan Currency to identify a note.',
  cameraReady: 'Camera ready. Place one currency note in front of the camera.',
  capture: 'Capture note', retake: 'Retake', analyze: 'Analyze image', readResult: 'Read Result', scanAgain: 'Scan Again', home: 'Home',
  invalidNote: 'Not a valid currency note',
  supportedOnly: 'This application currently supports ten, twenty, fifty, one hundred, two hundred, and five hundred rupee notes.',
  insufficient: 'I cannot clearly see the note. Please move the phone slightly farther away and keep the whole note visible.',
  disagreement: 'I could not confidently identify the denomination. Please capture the entire note again in better lighting.',
  serverError: 'I could not connect to the CurrencyAI server. Please check the connection and try again.',
  demoPrediction: 'Demo prediction', signIn: 'Sign in', signUp: 'Create account', email: 'Email', password: 'Password', name: 'Name', confirmPassword: 'Confirm password',
};

const hi: typeof en = { ...en, tagline: 'आपका वॉइस-फर्स्ट करेंसी सहायक।', scanCurrency: 'करेंसी स्कैन करें', history: 'इतिहास', howItWorks: 'यह कैसे काम करता है', settings: 'सेटिंग्स', profile: 'प्रोफ़ाइल', cameraReady: 'कैमरा तैयार है। कैमरे के सामने एक करेंसी नोट रखें।', capture: 'नोट की फोटो लें', retake: 'फिर से लें', analyze: 'चित्र जाँचें', readResult: 'परिणाम सुनें', scanAgain: 'फिर स्कैन करें', home: 'होम', invalidNote: 'यह वैध करेंसी नोट नहीं है', supportedOnly: 'यह ऐप अभी दस, बीस, पचास, एक सौ, दो सौ और पाँच सौ रुपये के नोट पहचानता है।', insufficient: 'नोट साफ़ दिखाई नहीं दे रहा। फोन थोड़ा दूर रखें और पूरा नोट दिखाएँ।', disagreement: 'मैं नोट की राशि निश्चित रूप से नहीं पहचान पाया। बेहतर रोशनी में पूरा नोट फिर से लें।', serverError: 'CurrencyAI सर्वर से संपर्क नहीं हो सका। कनेक्शन जाँचकर फिर प्रयास करें।', demoPrediction: 'डेमो अनुमान', signIn: 'साइन इन', signUp: 'खाता बनाएँ', email: 'ईमेल', password: 'पासवर्ड', name: 'नाम', confirmPassword: 'पासवर्ड फिर लिखें', appName: 'CurrencyAI', homeAnnouncement: 'आप होम स्क्रीन पर हैं। नोट पहचानने के लिए करेंसी स्कैन करें दबाएँ।' };
const bn: typeof en = { ...en, tagline: 'আপনার ভয়েস-ফার্স্ট কারেন্সি সহায়ক।', scanCurrency: 'কারেন্সি স্ক্যান করুন', history: 'ইতিহাস', howItWorks: 'কীভাবে কাজ করে', settings: 'সেটিংস', profile: 'প্রোফাইল', cameraReady: 'ক্যামেরা প্রস্তুত। ক্যামেরার সামনে একটি নোট রাখুন।', capture: 'নোটের ছবি তুলুন', retake: 'আবার তুলুন', analyze: 'ছবি বিশ্লেষণ করুন', readResult: 'ফলাফল শুনুন', scanAgain: 'আবার স্ক্যান করুন', home: 'হোম', invalidNote: 'এটি বৈধ কারেন্সি নোট নয়', supportedOnly: 'এই অ্যাপটি বর্তমানে দশ, কুড়ি, পঞ্চাশ, একশো, দুশো এবং পাঁচশো টাকার নোট সমর্থন করে।', insufficient: 'নোটটি পরিষ্কার দেখা যাচ্ছে না। ফোনটি একটু দূরে সরিয়ে পুরো নোটটি দেখান।', disagreement: 'আমি নিশ্চিতভাবে নোটের মূল্য শনাক্ত করতে পারিনি। ভালো আলোতে পুরো নোটের ছবি আবার তুলুন।', serverError: 'CurrencyAI সার্ভারে সংযোগ করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।', demoPrediction: 'ডেমো অনুমান', signIn: 'সাইন ইন', signUp: 'অ্যাকাউন্ট তৈরি করুন', email: 'ইমেল', password: 'পাসওয়ার্ড', name: 'নাম', confirmPassword: 'পাসওয়ার্ড নিশ্চিত করুন', appName: 'CurrencyAI', homeAnnouncement: 'আপনি হোম স্ক্রিনে আছেন। নোট শনাক্ত করতে কারেন্সি স্ক্যান করুন চাপুন।' };

export const translations = { en, hi, bn };
export type TranslationKey = keyof typeof en;
