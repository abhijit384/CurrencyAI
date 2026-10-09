import type { Language } from './translations';
import { translateUiText } from './translateUiText';

const phrases: Record<Exclude<Language, 'en'>, Record<string, string>> = {
  hi: {
    'Welcome to CurrencyAI. I can help you identify supported Indian currency notes using your camera. I will guide you by voice. Choose Log In if you have an account, or Sign Up to create one.': 'CurrencyAI में आपका स्वागत है। मैं कैमरे से भारतीय करेंसी नोट पहचानने में मदद करूँगा और आवाज़ से निर्देश दूँगा। खाता है तो लॉग इन चुनें, नया खाता बनाने के लिए साइन अप चुनें।',
    'Sign up. First, enter your name.': 'साइन अप करें। पहले अपना नाम डालें।',
    'Enter your name for your CurrencyAI account.': 'अपने CurrencyAI खाते के लिए अपना नाम डालें।',
    'Now enter your email address. We will send a verification code to this address.': 'अब अपना ईमेल पता डालें। हम इस पते पर सत्यापन कोड भेजेंगे।',
    'Now create your password. Use between eight and one hundred twenty eight characters.': 'अब पासवर्ड बनाएँ। आठ से एक सौ अट्ठाईस अक्षरों का पासवर्ड रखें।',
    'Re-enter your password to confirm it.': 'पुष्टि के लिए पासवर्ड फिर डालें।',
    'Log in. Enter your email address and password.': 'लॉग इन करें। अपना ईमेल पता और पासवर्ड डालें।',
    'Enter your password. This is a secure text field.': 'अपना पासवर्ड डालें। यह सुरक्षित टेक्स्ट फ़ील्ड है।',
    'Forgot password. Enter your account email to request a reset code.': 'पासवर्ड भूल गए। रीसेट कोड पाने के लिए खाते का ईमेल डालें।',
    'Create your new password. Use eight to one hundred twenty eight characters, then re-enter it to confirm.': 'नया पासवर्ड बनाएँ। आठ से एक सौ अट्ठाईस अक्षर रखें, फिर पुष्टि के लिए दोबारा डालें।',
    'Your password has been updated. Log in with your new password to continue.': 'आपका पासवर्ड बदल गया है। आगे बढ़ने के लिए नए पासवर्ड से लॉग इन करें।',
    'Accessibility settings. Choose whether you want spoken guidance. Adjust speech speed, haptics and motion preferences, or continue to Home.': 'सुलभता सेटिंग्स। आवाज़ के निर्देश चुनें। बोलने की गति, हैप्टिक्स और गति प्रभाव बदलें या होम पर जाएँ।',
    'One required step before using CurrencyAI. Add your Indian mobile number and date of birth. We do not send phone verification codes. Only the information missing from your profile is requested.': 'CurrencyAI इस्तेमाल करने से पहले एक ज़रूरी चरण। अपना भारतीय मोबाइल नंबर और जन्मतिथि जोड़ें। हम फोन पर सत्यापन कोड नहीं भेजते। केवल गायब जानकारी माँगी जाती है।',
    'CurrencyAI Home. Choose Scan Currency to identify a note. With TalkBack, double tap to activate a control.': 'CurrencyAI होम। नोट पहचानने के लिए करेंसी स्कैन चुनें। TalkBack में नियंत्रण चलाने के लिए दो बार टैप करें।',
    'Camera ready. Place one currency note in front of the camera.': 'कैमरा तैयार है। कैमरे के सामने एक करेंसी नोट रखें।',
    'Hold one note in front of the rear camera. Choose hands-free capture or capture immediately.': 'रियर कैमरे के सामने एक नोट रखें। हैंड्स-फ्री कैप्चर चुनें या तुरंत फोटो लें।',
    'Hold one note in front of the rear camera.': 'रियर कैमरे के सामने एक नोट रखें।',
    'Taking picture.': 'फोटो ली जा रही है।', 'Captured. Analyzing the note.': 'फोटो ली गई। नोट का विश्लेषण हो रहा है।',
    'Identifying the denomination.': 'नोट की राशि पहचानी जा रही है।', 'Denomination identified. Checking visible security features.': 'राशि पहचान ली गई। दिखाई देने वाली सुरक्षा विशेषताएँ जाँची जा रही हैं।',
    'Analysis is still in progress.': 'विश्लेषण अभी चल रहा है।', 'Scan history. Explore previous scans individually. Choose Refresh history to update this list.': 'स्कैन इतिहास। पुराने स्कैन एक-एक करके देखें। सूची अपडेट करने के लिए इतिहास रीफ्रेश चुनें।',
    'Settings. Adjust voice guidance, speech speed, haptics, motion preferences and capture mode.': 'सेटिंग्स। वॉइस निर्देश, बोलने की गति, हैप्टिक्स, गति प्रभाव और कैप्चर तरीका बदलें।',
    'CurrencyAI customer care. Type a question or choose Speak your question. Replies are spoken when voice guidance is on. If the assistants cannot resolve your issue, scroll down to review and create a customer care ticket.': 'CurrencyAI ग्राहक सहायता। सवाल लिखें या बोलें। वॉइस निर्देश चालू होने पर जवाब सुनाए जाते हैं। समाधान न मिले तो नीचे जाकर सहायता अनुरोध देखें और बनाएँ।',
    'The visible security features appear consistent with the expected note design.': 'दिखाई देने वाली सुरक्षा विशेषताएँ नोट के अपेक्षित डिज़ाइन से मेल खाती हैं।',
    'Suspicious visual features were detected. Please verify this note carefully.': 'संदिग्ध दृश्य विशेषताएँ मिलीं। कृपया इस नोट की सावधानी से जाँच करें।',
    'I could not verify enough visible security features from this scan.': 'इस स्कैन से पर्याप्त दिखाई देने वाली सुरक्षा विशेषताओं की पुष्टि नहीं हो सकी।',
    'Invalid scan. 2000 rupees is not supported by CurrencyAI.': 'अमान्य स्कैन। CurrencyAI दो हजार रुपये के नोट का समर्थन नहीं करता।',
    'Real.': 'असली।', 'Fake.': 'नकली।', 'Warning.': 'चेतावनी।', 'Specimen note. This is not valid circulating currency.': 'नमूना नोट। यह वैध प्रचलित मुद्रा नहीं है।',
    'I could not verify the visible security features. Try scanning the physical note again with better lighting and hold it steady.': 'दिखाई देने वाली सुरक्षा विशेषताओं की पुष्टि नहीं हो सकी। बेहतर रोशनी में असली नोट को स्थिर रखकर फिर स्कैन करें।',
    'You are already on that page.': 'आप पहले से इसी पेज पर हैं।',
    'Opening scan currency.': 'करेंसी स्कैन खोल रहा हूँ।',
    'Opening history.': 'इतिहास खोल रहा हूँ।',
    'Opening profile.': 'प्रोफ़ाइल खोल रहा हूँ।',
    'Opening settings.': 'सेटिंग्स खोल रहा हूँ।',
    'Opening customer care.': 'ग्राहक सहायता खोल रहा हूँ।',
    'Opening the camera. I will continue your command when the page is ready.': 'कैमरा खोल रहा हूँ। पेज तैयार होने पर आपका कमांड जारी रहेगा।',
  },
  bn: {
    'Welcome to CurrencyAI. I can help you identify supported Indian currency notes using your camera. I will guide you by voice. Choose Log In if you have an account, or Sign Up to create one.': 'CurrencyAI-তে স্বাগতম। ক্যামেরা দিয়ে ভারতীয় মুদ্রার নোট শনাক্ত করতে এবং ভয়েসে নির্দেশ দিতে আমি সাহায্য করব। অ্যাকাউন্ট থাকলে লগ ইন করুন, নতুন অ্যাকাউন্টের জন্য সাইন আপ করুন।',
    'Sign up. First, enter your name.': 'সাইন আপ করুন। প্রথমে আপনার নাম লিখুন।',
    'Enter your name for your CurrencyAI account.': 'আপনার CurrencyAI অ্যাকাউন্টের জন্য নাম লিখুন।',
    'Now enter your email address. We will send a verification code to this address.': 'এখন ইমেল ঠিকানা লিখুন। আমরা এই ঠিকানায় যাচাইকরণ কোড পাঠাব।',
    'Now create your password. Use between eight and one hundred twenty eight characters.': 'এখন পাসওয়ার্ড তৈরি করুন। আট থেকে একশো আঠাশটি অক্ষর ব্যবহার করুন।',
    'Re-enter your password to confirm it.': 'নিশ্চিত করতে পাসওয়ার্ড আবার লিখুন।',
    'Log in. Enter your email address and password.': 'লগ ইন করুন। ইমেল ঠিকানা ও পাসওয়ার্ড লিখুন।',
    'Enter your password. This is a secure text field.': 'আপনার পাসওয়ার্ড লিখুন। এটি একটি সুরক্ষিত টেক্সট ক্ষেত্র।',
    'Forgot password. Enter your account email to request a reset code.': 'পাসওয়ার্ড ভুলে গেছেন? রিসেট কোড পেতে অ্যাকাউন্টের ইমেল লিখুন।',
    'Create your new password. Use eight to one hundred twenty eight characters, then re-enter it to confirm.': 'নতুন পাসওয়ার্ড তৈরি করুন। আট থেকে একশো আঠাশটি অক্ষর লিখে নিশ্চিত করতে আবার লিখুন।',
    'Your password has been updated. Log in with your new password to continue.': 'আপনার পাসওয়ার্ড আপডেট হয়েছে। চালিয়ে যেতে নতুন পাসওয়ার্ড দিয়ে লগ ইন করুন।',
    'Accessibility settings. Choose whether you want spoken guidance. Adjust speech speed, haptics and motion preferences, or continue to Home.': 'সহজলভ্যতার সেটিংস। ভয়েস নির্দেশনা বেছে নিন। কথার গতি, হ্যাপটিকস ও অ্যানিমেশন বদলান অথবা হোমে যান।',
    'One required step before using CurrencyAI. Add your Indian mobile number and date of birth. We do not send phone verification codes. Only the information missing from your profile is requested.': 'CurrencyAI ব্যবহারের আগে একটি জরুরি ধাপ। ভারতীয় মোবাইল নম্বর ও জন্মতারিখ যোগ করুন। আমরা ফোনে যাচাইকরণ কোড পাঠাই না। শুধু অনুপস্থিত তথ্য চাওয়া হবে।',
    'CurrencyAI Home. Choose Scan Currency to identify a note. With TalkBack, double tap to activate a control.': 'CurrencyAI হোম। নোট শনাক্ত করতে কারেন্সি স্ক্যান বেছে নিন। TalkBack-এ কোনো নিয়ন্ত্রণ চালাতে দুবার ট্যাপ করুন।',
    'Camera ready. Place one currency note in front of the camera.': 'ক্যামেরা প্রস্তুত। ক্যামেরার সামনে একটি নোট ধরুন।',
    'Hold one note in front of the rear camera. Choose hands-free capture or capture immediately.': 'রিয়ার ক্যামেরার সামনে একটি নোট ধরুন। হ্যান্ডস-ফ্রি ক্যাপচার বেছে নিন অথবা এখনই ছবি তুলুন।',
    'Hold one note in front of the rear camera.': 'রিয়ার ক্যামেরার সামনে একটি নোট ধরুন।',
    'Taking picture.': 'ছবি তোলা হচ্ছে।', 'Captured. Analyzing the note.': 'ছবি তোলা হয়েছে। নোট বিশ্লেষণ হচ্ছে।',
    'Identifying the denomination.': 'নোটের মূল্য শনাক্ত হচ্ছে।', 'Denomination identified. Checking visible security features.': 'মূল্য শনাক্ত হয়েছে। দেখা যাচ্ছে এমন নিরাপত্তার বৈশিষ্ট্য পরীক্ষা হচ্ছে।',
    'Analysis is still in progress.': 'বিশ্লেষণ এখনও চলছে।', 'Scan history. Explore previous scans individually. Choose Refresh history to update this list.': 'স্ক্যানের ইতিহাস। আগের স্ক্যানগুলি আলাদা করে দেখুন। তালিকা আপডেট করতে ইতিহাস রিফ্রেশ বেছে নিন।',
    'Settings. Adjust voice guidance, speech speed, haptics, motion preferences and capture mode.': 'সেটিংস। ভয়েস নির্দেশনা, কথার গতি, হ্যাপটিকস, অ্যানিমেশন ও ক্যাপচারের পদ্ধতি বদলান।',
    'CurrencyAI customer care. Type a question or choose Speak your question. Replies are spoken when voice guidance is on. If the assistants cannot resolve your issue, scroll down to review and create a customer care ticket.': 'CurrencyAI গ্রাহক সহায়তা। প্রশ্ন লিখুন বা বলুন। ভয়েস নির্দেশনা চালু থাকলে উত্তর শোনানো হয়। সমাধান না হলে নিচে গিয়ে সহায়তার অনুরোধ দেখুন ও তৈরি করুন।',
    'The visible security features appear consistent with the expected note design.': 'দেখা যাচ্ছে এমন নিরাপত্তার বৈশিষ্ট্য নোটের প্রত্যাশিত নকশার সঙ্গে মেলে।',
    'Suspicious visual features were detected. Please verify this note carefully.': 'সন্দেহজনক দৃশ্য বৈশিষ্ট্য পাওয়া গেছে। নোটটি সতর্কভাবে যাচাই করুন।',
    'I could not verify enough visible security features from this scan.': 'এই স্ক্যান থেকে পর্যাপ্ত দৃশ্যমান নিরাপত্তার বৈশিষ্ট্য যাচাই করা যায়নি।',
    'Invalid scan. 2000 rupees is not supported by CurrencyAI.': 'অবৈধ স্ক্যান। CurrencyAI দুই হাজার টাকার নোট সমর্থন করে না।',
    'Real.': 'আসল।', 'Fake.': 'নকল।', 'Warning.': 'সতর্কতা।', 'Specimen note. This is not valid circulating currency.': 'নমুনা নোট। এটি বৈধ প্রচলিত মুদ্রা নয়।',
    'I could not verify the visible security features. Try scanning the physical note again with better lighting and hold it steady.': 'দেখা যাচ্ছে এমন নিরাপত্তার বৈশিষ্ট্য যাচাই করা যায়নি। ভালো আলোতে আসল নোটটি স্থির রেখে আবার স্ক্যান করুন।',
    'You are already on that page.': 'আপনি ইতিমধ্যেই এই পেজে আছেন।',
    'Opening scan currency.': 'কারেন্সি স্ক্যান খুলছি।',
    'Opening history.': 'ইতিহাস খুলছি।',
    'Opening profile.': 'প্রোফাইল খুলছি।',
    'Opening settings.': 'সেটিংস খুলছি।',
    'Opening customer care.': 'গ্রাহক সহায়তা খুলছি।',
    'Opening the camera. I will continue your command when the page is ready.': 'ক্যামেরা খুলছি। পেজ প্রস্তুত হলে আপনার কমান্ড চালিয়ে যাব।',
  },
};

export function localizeNarration(text: string, language: Language): string {
  if (language === 'en') return text;
  const dictionary = phrases[language];
  const direct = dictionary[text];
  if (direct) return direct;
  let translated = text;
  for (const [source, target] of Object.entries(dictionary).sort(([a], [b]) => b.length - a.length)) {
    translated = translated.replaceAll(source, target);
  }
  const denominationPrefix = language === 'hi' ? '$1 रुपये' : '$1 টাকা';
  translated = translated.replace(/\b(10|20|50|100|200|500|2000) rupees\b/gi, denominationPrefix);
  if (language === 'hi') {
    translated = translateGreeting(translated, 'Good morning', 'सुप्रभात')
      .replace(/^Good afternoon,?\s*/i, 'नमस्कार, ');
    translated = translateGreeting(translated, 'Good evening', 'शुभ संध्या');
  } else {
    translated = translateGreeting(translated, 'Good morning', 'সুপ্রভাত')
      .replace(/^Good afternoon,?\s*/i, 'শুভ অপরাহ্ণ, ');
    translated = translateGreeting(translated, 'Good evening', 'শুভ সন্ধ্যা');
  }
  return translateUiText(translated, language);
}

function translateGreeting(text: string, source: string, target: string) {
  const match = text.match(new RegExp(`^${source}(?:,\\s*([^.]*)?)?`, 'i'));
  if (!match) return text;
  const name = match[1]?.trim();
  return `${target}${name ? `, ${name}` : ''}${text.slice(match[0].length)}`;
}
