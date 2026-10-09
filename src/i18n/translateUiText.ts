import { translations, type Language } from './translations';

const extra: Record<Exclude<Language, 'en'>, Record<string, string>> = {
  hi: {
    'The automated visual assessment is not a guarantee of authenticity.': 'स्वचालित दृश्य आकलन प्रामाणिकता की गारंटी नहीं है।',
    'Automated visual assessment — not a guarantee of authenticity.': 'स्वचालित दृश्य आकलन प्रामाणिकता की गारंटी नहीं है।',
    'Why Real': 'असली क्यों', 'Why Fake': 'नकली क्यों', 'Unable to verify': 'सत्यापित नहीं हो सका',
    REAL: 'असली', FAKE: 'नकली', 'UNABLE TO VERIFY': 'सत्यापित नहीं हो सका',
    SPECIMEN: 'नमूना नोट', 'Scan Another Note': 'दूसरा नोट स्कैन करें', 'Scan Again': 'फिर स्कैन करें',
    'Open Help and Support': 'सहायता और समर्थन खोलें', 'Help & Support': 'सहायता और समर्थन',
    'Create support case': 'सहायता अनुरोध बनाएँ', Send: 'भेजें', 'Thinking…': 'सोच रहा है…',
    'Type your question…': 'अपना सवाल लिखें…', 'Speak your question': 'अपना सवाल बोलें',
    'Scroll down to create a customer-care ticket': 'सहायता अनुरोध बनाने के लिए नीचे जाएँ',
    'Would you like spoken guidance?': 'क्या आप आवाज़ में निर्देश सुनना चाहते हैं?',
    'Turn on spoken guidance': 'आवाज़ में निर्देश चालू करें', 'Keep voice guidance off': 'वॉइस मार्गदर्शन बंद रखें',
    'CurrencyAI can read page guidance, scan results and customer-care replies aloud. You can change this any time in Settings. All touch controls remain available. Enabling hands-free commands will ask for microphone permission.': 'CurrencyAI पेज के निर्देश, स्कैन के परिणाम और ग्राहक सहायता के जवाब बोलकर सुना सकता है। इसे सेटिंग्स में कभी भी बदलें। सभी टच नियंत्रण उपलब्ध रहेंगे। हैंड्स-फ्री कमांड चालू करने पर माइक्रोफ़ोन की अनुमति माँगी जाएगी।',
    'Voice guidance is on. Tap once to enable audio guidance in this browser.': 'वॉइस मार्गदर्शन चालू है। इस ब्राउज़र में ऑडियो और माइक्रोफ़ोन अनुमति देने के लिए एक बार टैप करें।',
    'Voice guidance is unavailable in this browser. All controls remain usable.': 'इस ब्राउज़र में वॉइस मार्गदर्शन उपलब्ध नहीं है। सभी नियंत्रण इस्तेमाल किए जा सकते हैं।',
    'Hands-free voice commands are listening. Say scan currency, capture, analyze, history, profile, settings, or customer care.': 'हैंड्स-फ्री वॉइस कमांड सुन रहा है। करेंसी स्कैन, फोटो लें, विश्लेषण करें, इतिहास, प्रोफ़ाइल, सेटिंग्स या ग्राहक सहायता कहें।',
    'This browser does not support hands-free voice commands. Use the Voice button or touch controls.': 'यह ब्राउज़र हैंड्स-फ्री वॉइस कमांड का समर्थन नहीं करता। वॉइस बटन या टच नियंत्रण इस्तेमाल करें।',
    'Listening. Speak now.': 'सुन रहा हूँ। अब बोलें।', 'I am doing that now.': 'अभी कर रहा हूँ।',
    'Opening the camera. I will continue your command when the page is ready.': 'कैमरा खोल रहा हूँ। पेज तैयार होने पर आपका कमांड जारी रहेगा।',
    'Your name': 'आपका नाम', 'Reply email': 'जवाब के लिए ईमेल',
  },
  bn: {
    'The automated visual assessment is not a guarantee of authenticity.': 'স্বয়ংক্রিয় দৃশ্য মূল্যায়ন আসল হওয়ার নিশ্চয়তা নয়।',
    'Automated visual assessment — not a guarantee of authenticity.': 'স্বয়ংক্রিয় দৃশ্য মূল্যায়ন আসল হওয়ার নিশ্চয়তা নয়।',
    'Why Real': 'আসল কেন', 'Why Fake': 'নকল কেন', 'Unable to verify': 'যাচাই করা যায়নি',
    REAL: 'আসল', FAKE: 'নকল', 'UNABLE TO VERIFY': 'যাচাই করা যায়নি',
    SPECIMEN: 'নমুনা নোট', 'Scan Another Note': 'অন্য নোট স্ক্যান করুন', 'Scan Again': 'আবার স্ক্যান করুন',
    'Open Help and Support': 'সহায়তা ও সমর্থন খুলুন', 'Help & Support': 'সহায়তা ও সমর্থন',
    'Create support case': 'সহায়তার অনুরোধ তৈরি করুন', Send: 'পাঠান', 'Thinking…': 'ভাবছে…',
    'Type your question…': 'আপনার প্রশ্ন লিখুন…', 'Speak your question': 'আপনার প্রশ্ন বলুন',
    'Scroll down to create a customer-care ticket': 'সহায়তার অনুরোধ তৈরি করতে নিচে যান',
    'Would you like spoken guidance?': 'আপনি কি ভয়েস নির্দেশনা শুনতে চান?',
    'Turn on spoken guidance': 'ভয়েস নির্দেশনা চালু করুন', 'Keep voice guidance off': 'ভয়েস নির্দেশনা বন্ধ রাখুন',
    'CurrencyAI can read page guidance, scan results and customer-care replies aloud. You can change this any time in Settings. All touch controls remain available. Enabling hands-free commands will ask for microphone permission.': 'CurrencyAI পেজের নির্দেশ, স্ক্যানের ফলাফল ও গ্রাহক সহায়তার উত্তর পড়ে শোনাতে পারে। সেটিংসে যেকোনো সময় এটি বদলান। সব টাচ নিয়ন্ত্রণ ব্যবহার করা যাবে। হ্যান্ডস-ফ্রি কমান্ড চালু করলে মাইক্রোফোনের অনুমতি চাওয়া হবে।',
    'Voice guidance is on. Tap once to enable audio guidance in this browser.': 'ভয়েস নির্দেশনা চালু আছে। এই ব্রাউজারে অডিও ও মাইক্রোফোনের অনুমতি দিতে একবার ট্যাপ করুন।',
    'Voice guidance is unavailable in this browser. All controls remain usable.': 'এই ব্রাউজারে ভয়েস নির্দেশনা উপলভ্য নয়। সব নিয়ন্ত্রণ ব্যবহার করা যাবে।',
    'Hands-free voice commands are listening. Say scan currency, capture, analyze, history, profile, settings, or customer care.': 'হ্যান্ডস-ফ্রি ভয়েস কমান্ড শুনছে। কারেন্সি স্ক্যান, ছবি তুলুন, বিশ্লেষণ, ইতিহাস, প্রোফাইল, সেটিংস বা গ্রাহক সহায়তা বলুন।',
    'This browser does not support hands-free voice commands. Use the Voice button or touch controls.': 'এই ব্রাউজার হ্যান্ডস-ফ্রি ভয়েস কমান্ড সমর্থন করে না। ভয়েস বোতাম বা টাচ নিয়ন্ত্রণ ব্যবহার করুন।',
    'Listening. Speak now.': 'শুনছি। এখন বলুন।', 'I am doing that now.': 'এখনই করছি।',
    'Opening the camera. I will continue your command when the page is ready.': 'ক্যামেরা খুলছি। পেজ প্রস্তুত হলে আপনার কমান্ড চালিয়ে যাব।',
    'Your name': 'আপনার নাম', 'Reply email': 'উত্তরের ইমেল',
  },
};

export function translateUiText(value: string, language: Language): string {
  if (language === 'en') return value;
  const exact = Object.entries(translations.en).find(([, english]) => english === value);
  return exact ? translations[language][exact[0] as keyof typeof translations.en] : extra[language][value] ?? value;
}
