/// Deterministic answers for common CurrencyAI questions. These are resolved
/// locally so known FAQs do not unnecessarily show the support-ticket flow.
class CustomerCareFaq {
  CustomerCareFaq._();

  static String? answerFor(String question, {required String language}) {
    final normalized = question
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9\u0900-\u097F\u0980-\u09FF]+'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    if (normalized.isEmpty) return null;

    if (_containsAny(normalized, const [
      '2000',
      '2 000',
      'two thousand',
      'दो हजार',
      'দুই হাজার',
    ])) {
      return _localized(
        language,
        'CurrencyAI marks ₹2,000 notes as unsupported because that denomination was withdrawn from circulation. It is not treated as a supported valid note.',
        'CurrencyAI ₹2,000 के नोट को असमर्थित बताता है क्योंकि यह मूल्यवर्ग चलन से वापस लिया गया है। इसे समर्थित वैध नोट नहीं माना जाता।',
        'এই মূল্যমানের নোট প্রচলন থেকে প্রত্যাহার করা হয়েছে, তাই CurrencyAI ₹২,০০০ নোটকে অসমর্থিত হিসেবে চিহ্নিত করে। এটিকে সমর্থিত বৈধ নোট হিসেবে ধরা হয় না।',
      );
    }

    if (_containsAny(normalized, const [
      'multiple notes',
      'more than one note',
      'two notes',
      'একাধিক নোট',
      'कई नोट',
    ])) {
      return _localized(
        language,
        'Place one banknote in view at a time. If multiple notes are detected, separate them and scan again so the camera can assess the intended note.',
        'एक बार में केवल एक नोट कैमरे के सामने रखें। कई नोट दिखें, तो उन्हें अलग करके दोबारा स्कैन करें।',
        'একবারে ক্যামেরার সামনে একটি নোট রাখুন। একাধিক নোট শনাক্ত হলে আলাদা করে আবার স্ক্যান করুন।',
      );
    }

    if (_containsAny(normalized, const [
      'supported denominations',
      'which denominations',
      'which notes',
      'supported notes',
      'কোন নোট',
      'সমর্থিত নোট',
      'कौन से नोट',
      'समर्थित नोट',
    ])) {
      return _localized(
        language,
        'CurrencyAI supports ₹10, ₹20, ₹50, ₹100, ₹200, and ₹500 notes. ₹2,000 is marked unsupported.',
        'CurrencyAI ₹10, ₹20, ₹50, ₹100, ₹200 और ₹500 के नोट पहचानता है। ₹2,000 को असमर्थित बताया जाता है।',
        'CurrencyAI ₹১০, ₹২০, ₹৫০, ₹১০০, ₹২০০ এবং ₹৫০০ নোট সমর্থন করে। ₹২,০০০ অসমর্থিত হিসেবে চিহ্নিত হয়।',
      );
    }

    if (_containsAny(normalized, const [
      'history',
      'previous scan',
      'saved scan',
      'scan record',
      'ইতিহাস',
      'হিস্ট্রি',
      'इतिहास',
    ])) {
      return _localized(
        language,
        'Open the History tab to view saved scans. A result is added only after you choose Save Result; you can delete one record or clear the history there.',
        'सेव किए गए स्कैन देखने के लिए History टैब खोलें। परिणाम तभी जुड़ता है जब आप Save Result चुनते हैं। वहीं से एक रिकॉर्ड या पूरी हिस्ट्री मिटा सकते हैं।',
        'সংরক্ষিত স্ক্যান দেখতে History ট্যাব খুলুন। Save Result নির্বাচন করলেই ফল সংরক্ষিত হয়। সেখান থেকে একটি রেকর্ড বা পুরো ইতিহাস মুছতে পারবেন।',
      );
    }

    if (_containsAny(normalized, const [
      'voice guidance',
      'voice command',
      'microphone',
      'speech',
      'mic',
      'কথা',
      'মাইক্রোফোন',
      'आवाज़',
      'आवाज',
      'माइक',
    ])) {
      return _localized(
        language,
        'Turn on Voice Guidance in Settings and allow microphone access when asked. Tap the microphone button, wait for the listening prompt to finish, then say a command such as “scan currency” or “open history.” The microphone stays active through pauses; tap it again to stop.',
        'Settings में Voice Guidance चालू करें और पूछे जाने पर माइक्रोफ़ोन की अनुमति दें। माइक्रोफ़ोन बटन दबाएँ, सुनने का संकेत पूरा होने दें, फिर “scan currency” या “open history” जैसा कमांड बोलें। विराम के दौरान भी सुनना जारी रहेगा; रोकने के लिए बटन फिर दबाएँ।',
        'Settings-এ Voice Guidance চালু করুন এবং চাইলে মাইক্রোফোনের অনুমতি দিন। মাইক্রোফোন বোতাম চাপুন, শোনার নির্দেশ শেষ হওয়া পর্যন্ত অপেক্ষা করুন, তারপর “scan currency” বা “open history” বলুন। বিরতির মধ্যেও মাইক্রোফোন শুনবে; থামাতে আবার বোতাম চাপুন।',
      );
    }

    if (_containsAny(normalized, const [
      'real or fake',
      'real fake',
      'authenticity',
      'unable to verify',
      'why fake',
      'why real',
      'असली',
      'नकली',
      'আসল',
      'নকল',
    ])) {
      return _localized(
        language,
        'The result shows REAL or FAKE only when the visual assessment has supporting evidence. UNABLE TO VERIFY means the image or available evidence was inconclusive. The automated assessment is not a guarantee; check the note with a bank if you remain unsure.',
        'दृश्य जाँच में पर्याप्त प्रमाण होने पर ही परिणाम REAL या FAKE दिखता है। UNABLE TO VERIFY का अर्थ है कि तस्वीर या उपलब्ध प्रमाण निर्णायक नहीं थे। यह स्वचालित जाँच गारंटी नहीं है; संदेह हो तो बैंक से पुष्टि करें।',
        'দৃশ্যমান মূল্যায়নে সমর্থনযোগ্য প্রমাণ থাকলেই REAL বা FAKE দেখানো হয়। UNABLE TO VERIFY মানে ছবি বা উপলভ্য প্রমাণ নিশ্চিত নয়। এটি নিশ্চয়তা নয়; সন্দেহ থাকলে ব্যাংকে যাচাই করুন।',
      );
    }

    if (_containsAny(normalized, const [
      'how to scan',
      'scan currency',
      'scan a note',
      'camera',
      'upload',
      'ছবি',
      'স্ক্যান',
      'कैमरा',
      'स्कैन',
    ])) {
      return _localized(
        language,
        'Choose Scan Currency on Home. Keep one complete note inside the camera guide, avoid glare, then capture it. You can also upload a supported image or a one-page PDF.',
        'Home पर Scan Currency चुनें। एक पूरा नोट कैमरा गाइड के अंदर रखें, चमक से बचें और कैप्चर करें। आप समर्थित इमेज या एक पेज की PDF भी अपलोड कर सकते हैं।',
        'Home-এ Scan Currency নির্বাচন করুন। ক্যামেরার নির্দেশিকার মধ্যে একটি সম্পূর্ণ নোট রাখুন, ঝলক এড়িয়ে ছবি তুলুন। সমর্থিত ছবি বা এক পাতার PDF-ও আপলোড করতে পারেন।',
      );
    }

    if (_containsAny(normalized, const [
      'ticket',
      'support case',
      'টিকিট',
      'सपोर्ट टिकट',
    ])) {
      return _localized(
        language,
        'Ask your question here first. CurrencyAI answers common app questions directly. If it cannot resolve your issue, it will show a support-case review below the chat.',
        'पहले अपना सवाल यहाँ पूछें। CurrencyAI सामान्य ऐप सवालों के सीधे जवाब देता है। समस्या हल न हो तो चैट के नीचे सपोर्ट केस की समीक्षा दिखेगी।',
        'আগে এখানে আপনার প্রশ্ন করুন। CurrencyAI সাধারণ অ্যাপ-সংক্রান্ত প্রশ্নের উত্তর দেয়। সমস্যা সমাধান না হলে চ্যাটের নিচে সাপোর্ট কেস পর্যালোচনার অপশন দেখাবে।',
      );
    }

    return null;
  }

  static bool _containsAny(String text, List<String> phrases) =>
      phrases.any(text.contains);

  static String _localized(
    String language,
    String english,
    String hindi,
    String bengali,
  ) => switch (language) {
    'hi' => hindi,
    'bn' => bengali,
    _ => english,
  };
}
