import type { Preferences } from '@/hooks/usePreferences';

export type AppLanguage = Preferences['language'];

const phrases: Record<Exclude<AppLanguage, 'en'>, Record<string, string>> = {
  hi: {
    Home: 'होम', Scan: 'स्कैन', 'Scan a Note': 'नोट स्कैन करें', History: 'इतिहास', Profile: 'प्रोफ़ाइल', Settings: 'सेटिंग्स',
    'Customer Care': 'ग्राहक सहायता', 'Help & Support': 'सहायता और समर्थन', 'Log out': 'लॉग आउट', 'Sign in': 'साइन इन', 'Create account': 'खाता बनाएँ',
    'Use camera': 'कैमरा इस्तेमाल करें', 'Retake photo': 'फिर से फोटो लें', 'Analyze note': 'नोट का विश्लेषण करें', 'Analyze image': 'चित्र का विश्लेषण करें',
    'Capture or upload': 'फोटो लें या अपलोड करें', 'Upload image or document': 'चित्र या दस्तावेज़ अपलोड करें', 'Choose File': 'फ़ाइल चुनें',
    'No file chosen': 'कोई फ़ाइल नहीं चुनी गई', 'Cancel scan': 'स्कैन रद्द करें', 'Cancel analysis': 'विश्लेषण रद्द करें', 'Analyzing your note': 'नोट का विश्लेषण हो रहा है',
    'Checking the visible denomination and note details.': 'दिखाई देने वाली राशि और नोट के विवरण जाँचे जा रहे हैं।', 'CurrencyAI is reviewing your image': 'CurrencyAI आपकी तस्वीर जाँच रहा है',
    'Scan result': 'स्कैन का परिणाम', 'Why Real': 'असली क्यों', 'Why Fake': 'नकली क्यों', 'UNABLE TO VERIFY': 'सत्यापित नहीं हो सका', REAL: 'असली', FAKE: 'नकली',
    'Unable to verify': 'सत्यापित नहीं हो सका', 'Automated visual assessment — not a guarantee of authenticity.': 'स्वचालित दृश्य आकलन प्रामाणिकता की गारंटी नहीं है।',
    'The automated visual assessment is not a guarantee of authenticity.': 'स्वचालित दृश्य आकलन प्रामाणिकता की गारंटी नहीं है।',
    'One note.': 'एक नोट।', 'A clearer result.': 'ज़्यादा स्पष्ट परिणाम।', 'Keep the whole note in view with even light and no glare.': 'समान रोशनी में पूरा नोट दिखाएँ और चमक से बचें।',
    'Choose how CurrencyAI looks on this device.': 'चुनें कि इस डिवाइस पर CurrencyAI कैसा दिखे।', 'Your comfort.': 'आपकी सुविधा।', 'Your controls.': 'आपके नियंत्रण।',
    'Accessibility settings': 'सुलभता सेटिंग्स', 'Interface and voice language': 'इंटरफ़ेस और आवाज़ की भाषा', 'Choose the language used for guidance.': 'निर्देशों के लिए भाषा चुनें।',
    'English': 'अंग्रेज़ी', 'Hindi': 'हिन्दी', 'Bengali': 'बंगाली', 'Voice Guidance': 'वॉइस मार्गदर्शन', 'Reduced Motion': 'कम गति प्रभाव', 'High Contrast': 'उच्च कंट्रास्ट',
    'Larger Interface': 'बड़ा इंटरफ़ेस', 'Larger Text': 'बड़ा टेक्स्ट', 'Voice guidance is on. Tap once to enable audio and microphone access in this browser.': 'वॉइस मार्गदर्शन चालू है। इस ब्राउज़र में ऑडियो और माइक्रोफ़ोन अनुमति देने के लिए एक बार टैप करें।',
    'CurrencyAI can read page guidance, scan results and customer-care replies aloud. You can change this any time in Settings. All touch and keyboard controls remain available. Enabling hands-free commands will request microphone permission.': 'CurrencyAI पेज के निर्देश, स्कैन के परिणाम और ग्राहक सहायता के जवाब बोलकर सुना सकता है। इसे सेटिंग्स में कभी भी बदलें। सभी टच और कीबोर्ड नियंत्रण उपलब्ध रहेंगे। हैंड्स-फ्री कमांड चालू करने पर माइक्रोफ़ोन की अनुमति माँगी जाएगी।',
    'CurrencyAI customer care': 'CurrencyAI ग्राहक सहायता', 'Ask CurrencyAI.': 'CurrencyAI से पूछें।', 'How can I help?': 'मैं आपकी कैसे मदद कर सकता हूँ?',
    'Which Indian banknotes can CurrencyAI identify?': 'CurrencyAI किन भारतीय नोटों को पहचान सकता है?', 'Why does a scan say Unable to verify?': 'स्कैन में सत्यापित नहीं हो सका क्यों दिखता है?',
    'How do I recover my account?': 'मैं अपना खाता कैसे वापस पा सकता हूँ?', 'How do I delete my account?': 'मैं अपना खाता कैसे हटाऊँ?', 'How do I enable voice guidance?': 'मैं वॉइस मार्गदर्शन कैसे चालू करूँ?',
    'Type your question…': 'अपना सवाल लिखें…', 'Speak your question': 'अपना सवाल बोलें', Send: 'भेजें', Thinking: 'सोच रहा है', 'Create support case': 'सहायता अनुरोध बनाएँ', 'Creating case…': 'अनुरोध बनाया जा रहा है…',
    'Keep chatting': 'बातचीत जारी रखें', 'Your name': 'आपका नाम', 'Reply email': 'जवाब के लिए ईमेल', 'Support case received': 'सहायता अनुरोध प्राप्त हुआ',
    'Scroll down to create a customer-care ticket': 'सहायता अनुरोध बनाने के लिए नीचे जाएँ', 'THE ASSISTANT COULDN’T RESOLVE THIS': 'सहायक इसका समाधान नहीं कर सका',
    'Don’t include passwords, one-time codes, API keys, or payment details. Chat messages are used to answer this request and aren’t written to server logs.': 'पासवर्ड, एक-बार उपयोग होने वाले कोड, API कुंजी या भुगतान विवरण न भेजें। संदेश इस अनुरोध का उत्तर देने के लिए उपयोग होते हैं और सर्वर लॉग में नहीं लिखे जाते।',
    'Voice input is ready.': 'वॉइस इनपुट तैयार है।', 'Listening. Speak now.': 'सुन रहा हूँ। अब बोलें।', 'Stop listening': 'सुनना बंद करें',
    'CurrencyAI is thinking': 'CurrencyAI सोच रहा है', 'Loading your secure profile…': 'आपकी सुरक्षित प्रोफ़ाइल लोड हो रही है…',
  },
  bn: {
    Home: 'হোম', Scan: 'স্ক্যান', 'Scan a Note': 'নোট স্ক্যান করুন', History: 'ইতিহাস', Profile: 'প্রোফাইল', Settings: 'সেটিংস',
    'Customer Care': 'গ্রাহক সহায়তা', 'Help & Support': 'সহায়তা ও সমর্থন', 'Log out': 'লগ আউট', 'Sign in': 'সাইন ইন', 'Create account': 'অ্যাকাউন্ট তৈরি করুন',
    'Use camera': 'ক্যামেরা ব্যবহার করুন', 'Retake photo': 'আবার ছবি তুলুন', 'Analyze note': 'নোট বিশ্লেষণ করুন', 'Analyze image': 'ছবি বিশ্লেষণ করুন',
    'Capture or upload': 'ছবি তুলুন বা আপলোড করুন', 'Upload image or document': 'ছবি বা নথি আপলোড করুন', 'Choose File': 'ফাইল বেছে নিন',
    'No file chosen': 'কোনও ফাইল বেছে নেওয়া হয়নি', 'Cancel scan': 'স্ক্যান বাতিল করুন', 'Cancel analysis': 'বিশ্লেষণ বাতিল করুন', 'Analyzing your note': 'নোট বিশ্লেষণ হচ্ছে',
    'Checking the visible denomination and note details.': 'দেখা যাচ্ছে এমন মূল্য ও নোটের বিবরণ পরীক্ষা করা হচ্ছে।', 'CurrencyAI is reviewing your image': 'CurrencyAI আপনার ছবি পরীক্ষা করছে',
    'Scan result': 'স্ক্যানের ফলাফল', 'Why Real': 'আসল কেন', 'Why Fake': 'নকল কেন', 'UNABLE TO VERIFY': 'যাচাই করা যায়নি', REAL: 'আসল', FAKE: 'নকল',
    'Unable to verify': 'যাচাই করা যায়নি', 'Automated visual assessment — not a guarantee of authenticity.': 'স্বয়ংক্রিয় দৃশ্য মূল্যায়ন আসল হওয়ার নিশ্চয়তা নয়।',
    'The automated visual assessment is not a guarantee of authenticity.': 'স্বয়ংক্রিয় দৃশ্য মূল্যায়ন আসল হওয়ার নিশ্চয়তা নয়।',
    'One note.': 'একটি নোট।', 'A clearer result.': 'আরও স্পষ্ট ফলাফল।', 'Keep the whole note in view with even light and no glare.': 'সমান আলোতে পুরো নোটটি দেখান এবং ঝলক এড়িয়ে চলুন।',
    'Choose how CurrencyAI looks on this device.': 'এই ডিভাইসে CurrencyAI কেমন দেখাবে তা বেছে নিন।', 'Your comfort.': 'আপনার স্বাচ্ছন্দ্য।', 'Your controls.': 'আপনার নিয়ন্ত্রণ।',
    'Accessibility settings': 'সহজলভ্যতার সেটিংস', 'Interface and voice language': 'ইন্টারফেস ও ভয়েসের ভাষা', 'Choose the language used for guidance.': 'নির্দেশনার ভাষা বেছে নিন।',
    'English': 'ইংরেজি', 'Hindi': 'হিন্দি', 'Bengali': 'বাংলা', 'Voice Guidance': 'ভয়েস নির্দেশনা', 'Reduced Motion': 'কম অ্যানিমেশন', 'High Contrast': 'উচ্চ কনট্রাস্ট',
    'Larger Interface': 'বড় ইন্টারফেস', 'Larger Text': 'বড় লেখা', 'Voice guidance is on. Tap once to enable audio and microphone access in this browser.': 'ভয়েস নির্দেশনা চালু আছে। এই ব্রাউজারে অডিও ও মাইক্রোফোনের অনুমতি দিতে একবার ট্যাপ করুন।',
    'CurrencyAI can read page guidance, scan results and customer-care replies aloud. You can change this any time in Settings. All touch and keyboard controls remain available. Enabling hands-free commands will request microphone permission.': 'CurrencyAI পেজের নির্দেশ, স্ক্যানের ফলাফল ও গ্রাহক সহায়তার উত্তর পড়ে শোনাতে পারে। সেটিংসে যেকোনো সময় এটি বদলান। সব টাচ ও কীবোর্ড নিয়ন্ত্রণ ব্যবহার করা যাবে। হ্যান্ডস-ফ্রি কমান্ড চালু করলে মাইক্রোফোনের অনুমতি চাওয়া হবে।',
    'CurrencyAI customer care': 'CurrencyAI গ্রাহক সহায়তা', 'Ask CurrencyAI.': 'CurrencyAI-কে জিজ্ঞাসা করুন।', 'How can I help?': 'আমি কীভাবে সাহায্য করতে পারি?',
    'Which Indian banknotes can CurrencyAI identify?': 'CurrencyAI কোন ভারতীয় নোট শনাক্ত করতে পারে?', 'Why does a scan say Unable to verify?': 'স্ক্যানে যাচাই করা যায়নি কেন দেখায়?',
    'How do I recover my account?': 'আমি কীভাবে আমার অ্যাকাউন্ট পুনরুদ্ধার করব?', 'How do I delete my account?': 'আমি কীভাবে আমার অ্যাকাউন্ট মুছব?', 'How do I enable voice guidance?': 'আমি কীভাবে ভয়েস নির্দেশনা চালু করব?',
    'Type your question…': 'আপনার প্রশ্ন লিখুন…', 'Speak your question': 'আপনার প্রশ্ন বলুন', Send: 'পাঠান', Thinking: 'ভাবছে', 'Create support case': 'সহায়তার অনুরোধ তৈরি করুন', 'Creating case…': 'অনুরোধ তৈরি হচ্ছে…',
    'Keep chatting': 'চ্যাট চালিয়ে যান', 'Your name': 'আপনার নাম', 'Reply email': 'উত্তরের ইমেল', 'Support case received': 'সহায়তার অনুরোধ পাওয়া গেছে',
    'Scroll down to create a customer-care ticket': 'সহায়তার অনুরোধ তৈরি করতে নিচে যান', 'THE ASSISTANT COULDN’T RESOLVE THIS': 'সহায়ক এটি সমাধান করতে পারেনি',
    'Don’t include passwords, one-time codes, API keys, or payment details. Chat messages are used to answer this request and aren’t written to server logs.': 'পাসওয়ার্ড, একবারের কোড, API কী বা পেমেন্টের তথ্য পাঠাবেন না। বার্তাগুলি এই অনুরোধের উত্তর দিতে ব্যবহৃত হয় এবং সার্ভার লগে লেখা হয় না।',
    'Voice input is ready.': 'ভয়েস ইনপুট প্রস্তুত।', 'Listening. Speak now.': 'শুনছি। এখন বলুন।', 'Stop listening': 'শোনা বন্ধ করুন',
    'CurrencyAI is thinking': 'CurrencyAI ভাবছে', 'Loading your secure profile…': 'আপনার সুরক্ষিত প্রোফাইল লোড হচ্ছে…',
  },
};

export function localizeWebText(value: string, language: AppLanguage): string {
  if (language === 'en') return value;
  const trimmed = value.trim();
  const translated = phrases[language][trimmed];
  return translated === undefined ? value : value.replace(trimmed, translated);
}

export const localizedGuidance: Partial<Record<AppLanguage, Record<string, string>>> = {
  hi: {
    '/': 'CurrencyAI में आपका स्वागत है, भारतीय करेंसी के लिए आपका सुलभ सहायक। स्कैन, इतिहास, प्रोफ़ाइल और सेटिंग्स तक आवाज़ से पहुँचें। परिणाम स्वचालित दृश्य आकलन है और प्रामाणिकता की गारंटी नहीं है।',
    '/scan': 'CurrencyAI स्कैनर। कैमरा खोलें या एक नोट की तस्वीर अपलोड करें। पूरा नोट समान रोशनी में रखें और चमक से बचें। नोट तैयार होने पर नोट का विश्लेषण करें चुनें। वेब स्कैनिंग के लिए इंटरनेट आवश्यक है।',
    '/dashboard': 'आपका CurrencyAI डैशबोर्ड। नया नोट स्कैन करें, इतिहास देखें, प्रोफ़ाइल बदलें या सुलभता और आवाज़ की सेटिंग्स खोलें।',
    '/history': 'स्कैन इतिहास। आपके सहेजे गए परिणाम यहाँ दिखते हैं। किसी परिणाम को खोलकर उसका विवरण सुनें या पढ़ें।',
    '/profile': 'आपकी CurrencyAI प्रोफ़ाइल। अपना नाम, भारतीय मोबाइल नंबर और जन्मतिथि देखें या बदलें।',
    '/settings': 'CurrencyAI सेटिंग्स। आवाज़, भाषा, टेक्स्ट और गति प्राथमिकताएँ बदलें।',
    '/settings/accessibility': 'सुलभता सेटिंग्स। आवाज़ और हैंड्स-फ्री कमांड चालू या बंद करें। भाषा, गति, कंट्रास्ट और टेक्स्ट आकार चुनें।',
    '/customer-care': 'CurrencyAI ग्राहक सहायता। हिंदी में सवाल लिखें या बोलें। जवाब आवाज़ में सुनने के लिए वॉइस मार्गदर्शन चालू रखें। समाधान न मिले तो नीचे जाकर सहायता अनुरोध बनाएँ।',
    '/login': 'CurrencyAI में साइन इन करें। Google या Microsoft से जारी रखें, या ईमेल और पासवर्ड डालें।',
    '/signup': 'CurrencyAI खाता बनाएँ। नाम, भारतीय मोबाइल नंबर, जन्मतिथि, ईमेल और पासवर्ड भरें। ईमेल सत्यापन आवश्यक है।',
    '/complete-profile': 'प्रोफ़ाइल पूरी करें। केवल गायब जन्मतिथि या भारतीय मोबाइल नंबर भरें और ईमेल से सत्यापित करें।',
  },
  bn: {
    '/': 'CurrencyAI-তে স্বাগতম, ভারতীয় মুদ্রার জন্য আপনার সহজলভ্য সহায়ক। ভয়েসে স্ক্যান, ইতিহাস, প্রোফাইল ও সেটিংসে যান। ফলাফল স্বয়ংক্রিয় দৃশ্য মূল্যায়ন, আসল হওয়ার নিশ্চয়তা নয়।',
    '/scan': 'CurrencyAI স্ক্যানার। ক্যামেরা খুলুন অথবা একটি নোটের ছবি আপলোড করুন। সমান আলোতে পুরো নোটটি দেখান এবং ঝলক এড়িয়ে চলুন। ছবি তৈরি হলে নোট বিশ্লেষণ করুন বেছে নিন। ওয়েব স্ক্যানের জন্য ইন্টারনেট দরকার।',
    '/dashboard': 'আপনার CurrencyAI ড্যাশবোর্ড। নতুন নোট স্ক্যান করুন, ইতিহাস দেখুন, প্রোফাইল বদলান অথবা সহজলভ্যতা ও ভয়েস সেটিংস খুলুন।',
    '/history': 'স্ক্যানের ইতিহাস। আপনার সংরক্ষিত ফলাফল এখানে দেখা যায়। কোনো ফলাফল খুলে তার বিবরণ শুনুন বা পড়ুন।',
    '/profile': 'আপনার CurrencyAI প্রোফাইল। নাম, ভারতীয় মোবাইল নম্বর ও জন্মতারিখ দেখুন বা বদলান।',
    '/settings': 'CurrencyAI সেটিংস। ভয়েস, ভাষা, লেখা ও অ্যানিমেশনের পছন্দ বদলান।',
    '/settings/accessibility': 'সহজলভ্যতার সেটিংস। ভয়েস ও হ্যান্ডস-ফ্রি কমান্ড চালু বা বন্ধ করুন। ভাষা, গতি, কনট্রাস্ট ও লেখার আকার বেছে নিন।',
    '/customer-care': 'CurrencyAI গ্রাহক সহায়তা। বাংলায় প্রশ্ন লিখুন বা বলুন। উত্তর শুনতে ভয়েস নির্দেশনা চালু রাখুন। সমাধান না হলে নিচে গিয়ে সহায়তার অনুরোধ তৈরি করুন।',
    '/login': 'CurrencyAI-তে সাইন ইন করুন। Google বা Microsoft দিয়ে চালিয়ে যান, অথবা ইমেল ও পাসওয়ার্ড লিখুন।',
    '/signup': 'CurrencyAI অ্যাকাউন্ট তৈরি করুন। নাম, ভারতীয় মোবাইল নম্বর, জন্মতারিখ, ইমেল ও পাসওয়ার্ড দিন। ইমেল যাচাই দরকার।',
    '/complete-profile': 'প্রোফাইল সম্পূর্ণ করুন। শুধু অনুপস্থিত জন্মতারিখ বা ভারতীয় মোবাইল নম্বর দিন এবং ইমেলে যাচাই করুন।',
  },
};

export function greetingForLanguage(name: string, language: AppLanguage) {
  if (language === 'hi') return `नमस्ते ${name}।`;
  if (language === 'bn') return `নমস্কার ${name}।`;
  return `Hello ${name}.`;
}
