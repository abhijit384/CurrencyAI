/// Built-in translations for core app text and voice prompts.
class AppStrings {
  AppStrings._();
  static String _language = 'en';
  static String get language => _language;
  static void updateLanguage(String code) {
    _language = const {'en', 'hi', 'bn'}.contains(code) ? code : 'en';
  }

  static const Map<String, String> _hi = {
    'Home': 'होम',
    'Scan': 'स्कैन',
    'History': 'इतिहास',
    'Settings': 'सेटिंग्स',
    'Profile': 'प्रोफ़ाइल',
    'Appearance': 'रूप-रंग',
    'Support': 'सहायता',
    'Account': 'खाता',
    'Voice & Accessibility': 'आवाज़ और सुगम्यता',
    'Scan Currency': 'मुद्रा स्कैन करें',
    'Settings & Accessibility': 'सेटिंग्स और सुगम्यता',
    'Help & Support': 'सहायता और समर्थन',
    'Delete Account': 'खाता हटाएँ',
    'Spoken Voice Guidance': 'आवाज़ में मार्गदर्शन',
    'Speech Speed': 'बोलने की गति',
    'Haptic Feedback': 'हैप्टिक प्रतिक्रिया',
    'Reduced Motion': 'कम गति वाले एनिमेशन',
    'Language': 'भाषा',
    'App and voice language': 'ऐप और आवाज़ की भाषा',
    'English': 'अंग्रेज़ी',
    'हिन्दी': 'हिन्दी',
    'বাংলা': 'बंगाली',
    'System Default': 'सिस्टम डिफ़ॉल्ट',
    'Light Theme': 'लाइट थीम',
    'Dark Theme': 'डार्क थीम',
    'Language changed to Hindi.':
        'ऐप और आवाज़ की भाषा हिन्दी में बदल दी गई है।',
    'Language changed to Bengali.':
        'ऐप और आवाज़ की भाषा बंगाली में बदल दी गई है।',
    'Language changed to English.':
        'ऐप और आवाज़ की भाषा अंग्रेज़ी में बदल दी गई है।',
    'Hindi or Bengali speech data is unavailable on this device. Install the selected language in Android Text-to-speech settings.': 'इस डिवाइस पर चुनी गई भाषा की आवाज़ उपलब्ध नहीं है। Android टेक्स्ट-टू-स्पीच सेटिंग्स में भाषा इंस्टॉल करें।',
    'Voice Ready': 'आवाज़ तैयार है',
    'On-Device AI': 'डिवाइस पर AI',
    'Recognize Indian Currency': 'भारतीय मुद्रा पहचानें',
    'Scan Now': 'अभी स्कैन करें',
    'Supported Banknotes': 'समर्थित नोट',
    'Features & Tools': 'सुविधाएँ और टूल',
    'How to Scan': 'स्कैन कैसे करें',
    'Tips for accurate detection': 'सटीक पहचान के सुझाव',
    'Recent Scans': 'हाल के स्कैन',
    'View All': 'सभी देखें',
    'No scans recorded yet': 'अभी तक कोई स्कैन दर्ज नहीं है',
    'Scan your first note using the button above.':
        'ऊपर दिए बटन से अपना पहला नोट स्कैन करें।',
    'Understood': 'समझ गया',
    'Close': 'बंद करें',
    'Camera Scanner': 'कैमरा स्कैनर',
    'Retry Permission': 'अनुमति फिर से जाँचें',
    'Tap to cancel': 'रद्द करने के लिए टैप करें',
    'Hold note horizontal': 'नोट सीधा रखें',
    'Choose image or one-page PDF': 'चित्र या एक पेज की PDF चुनें',
    'IMAGE ANALYSIS': 'चित्र विश्लेषण',
    'Reading visible details': 'दिखाई देने वाली जानकारी पढ़ रहे हैं',
    'Analyzing banknote': 'नोट का विश्लेषण हो रहा है',
    'Recognition Result': 'पहचान का परिणाम',
    'Denomination identified': 'मूल्यवर्ग पहचाना गया',
    'Currency Note Assessment': 'नोट का आकलन',
    'Delete Scan Record': 'स्कैन रिकॉर्ड हटाएँ',
    'Cancel': 'रद्द करें',
    'Delete': 'हटाएँ',
    'Clear All History': 'पूरा इतिहास मिटाएँ',
    'Clear All': 'सभी मिटाएँ',
    'Scan History': 'स्कैन इतिहास',
    'No Scans Yet': 'अभी कोई स्कैन नहीं',
    'Update Profile': 'प्रोफ़ाइल अपडेट करें',
    'Save': 'सहेजें',
    'Log Out': 'लॉग आउट',
    'My Profile': 'मेरी प्रोफ़ाइल',
    'Create Account': 'खाता बनाएँ',
    'Join CurrencyAI': 'CurrencyAI से जुड़ें',
    'Already have an account?': 'क्या आपका पहले से खाता है?',
    'Welcome Back': 'वापसी पर स्वागत है',
    'Sign in to access your scan history and personalized preferences.':
        'स्कैन इतिहास और अपनी पसंद देखने के लिए साइन इन करें।',
    'Forgot Password?': 'पासवर्ड भूल गए?',
    'Don\'t have an account?': 'खाता नहीं है?',
    'Sign Up': 'साइन अप करें',
    'Reset Password': 'पासवर्ड रीसेट करें',
    'Secure sign-in': 'सुरक्षित साइन-इन',
    'Continue to login': 'लॉगिन पर जाएँ',
    'Verify Code': 'कोड सत्यापित करें',
    'Complete your profile': 'अपनी प्रोफ़ाइल पूरी करें',
    'A couple of details are required': 'कुछ जानकारी देना ज़रूरी है',
    'Indian mobile number': 'भारतीय मोबाइल नंबर',
    'Date of birth (YYYY-MM-DD)': 'जन्मतिथि (YYYY-MM-DD)',
    'New Password': 'नया पासवर्ड',
    'Skip': 'छोड़ें',
    'Get Started': 'शुरू करें',
    'Continue': 'जारी रखें',
    'Intelligent Currency Assistant': 'बुद्धिमान मुद्रा सहायक',
    'Smart Recognition at Your Fingertips': 'आसान और स्मार्ट पहचान',
    'Log In': 'लॉग इन',
    'Ask CurrencyAI': 'CurrencyAI से पूछें',
    'Your question': 'आपका सवाल',
    'Describe what you need help with':
        'बताएँ कि आपको किस चीज़ में सहायता चाहिए',
    'Send question': 'सवाल भेजें',
    'Keep chatting': 'चैट जारी रखें',
    'Listening now. Say a CurrencyAI command.':
        'मैं सुन रहा हूँ। CurrencyAI को अपना निर्देश बोलें।',
    'I did not hear a command. Tap the microphone and try again.':
        'कोई निर्देश सुनाई नहीं दिया। माइक्रोफ़ोन दबाकर फिर से बोलें।',
    'Microphone unavailable. Check microphone permission and try again.':
        'माइक्रोफ़ोन उपलब्ध नहीं है। अनुमति जाँचें और फिर कोशिश करें।',
    'I did not recognize that command. Try saying scan currency, open history, or help and support.': 'यह निर्देश समझ नहीं आया। मुद्रा स्कैन करें, इतिहास खोलें या सहायता कहें।',
    'Open the currency scanner first.': 'पहले मुद्रा स्कैनर खोलें।',
    'Voice guidance enabled.': 'आवाज़ में मार्गदर्शन चालू है।',
    'Speech speed set.': 'बोलने की गति बदल दी गई है।',
    'REAL': 'असली',
    'FAKE': 'नकली',
    'SPECIMEN': 'नमूना',
    'UNABLE_TO_VERIFY': 'सत्यापित नहीं हो सका',
    'HIGH': 'उच्च',
    'MODERATE': 'मध्यम',
    'LOW': 'कम',
    'Multiple Notes Detected': 'एक से अधिक नोट मिले',
    'Uncertain Recognition': 'पहचान स्पष्ट नहीं',
    'No Banknote Detected': 'कोई नोट नहीं मिला',
    'Model Unavailable': 'मॉडल उपलब्ध नहीं',
    'Image Needs Adjustment': 'चित्र में सुधार आवश्यक',
    'Scanning Result': 'स्कैन का परिणाम',
    'Analyzing note features.': 'नोट की विशेषताओं का विश्लेषण हो रहा है।',
    'Camera access is needed to scan currency.':
        'मुद्रा स्कैन करने के लिए कैमरे की अनुमति चाहिए।',
    'Hold steady. Capture in five seconds.':
        'स्थिर रखें। पाँच सेकंड में तस्वीर ली जाएगी।',
    'Countdown cancelled.': 'काउंटडाउन रद्द किया गया।',
    'Image selected. Analyzing the note.':
        'चित्र चुना गया। नोट का विश्लेषण हो रहा है।',
    'Capturing note. Analyzing now.':
        'नोट की तस्वीर ली जा रही है। विश्लेषण शुरू है।',
    'An error occurred during recognition. Please try scanning again.':
        'पहचान के दौरान त्रुटि हुई। कृपया फिर से स्कैन करें।',
    'You have been logged out.': 'आप लॉग आउट हो गए हैं।',
    'Record deleted.': 'रिकॉर्ड हटा दिया गया।',
    'All history records cleared.': 'इतिहास के सभी रिकॉर्ड मिटा दिए गए।',
    'History refreshed.': 'इतिहास अपडेट किया गया।',
    'Multiple currency notes detected. Please scan one note at a time.':
        'एक से अधिक नोट मिले। कृपया एक बार में एक नोट स्कैन करें।',
    'No currency note detected. Please place an Indian currency note in view.':
        'कोई नोट नहीं मिला। कृपया भारतीय मुद्रा नोट को कैमरे के सामने रखें।',
    'Scanning completed.': 'स्कैन पूरा हुआ।',
    'The image needs better light, detail, or framing. Please scan the note again.':
        'चित्र में रोशनी, विवरण या फ्रेम बेहतर होना चाहिए। फिर स्कैन करें।',
    'Could not verify note denomination with certainty. Please adjust lighting and hold steady.': 'नोट का मूल्य निश्चित रूप से नहीं पहचाना जा सका। रोशनी ठीक करें और कैमरा स्थिर रखें।',
    'Why: ': 'कारण: ',
    'Why Specimen?': 'यह नमूना क्यों है?',
    'The printed CHILDREN BANK marking identifies this as a novelty note, not circulating currency.': 'छपा हुआ CHILDREN BANK चिह्न इसे चलन की मुद्रा के बजाय खिलौना नोट बताता है।',
    'Automated visual assessment — not a legal guarantee of authenticity.':
        'स्वचालित दृश्य जाँच — प्रामाणिकता की कानूनी गारंटी नहीं।',
    'Automated visual assessment, not a guarantee of authenticity.':
        'स्वचालित दृश्य जाँच; प्रामाणिकता की गारंटी नहीं।',
    'REAL. The visible features appear consistent with the note design.':
        'असली। दिखाई देने वाली विशेषताएँ नोट के डिज़ाइन से मेल खाती हैं।',
    'FAKE. Suspicious visual features were detected.':
        'नकली। संदेहास्पद दृश्य विशेषताएँ मिलीं।',
    'Specimen or sample note. It is not valid circulating currency.':
        'नमूना नोट। यह चलन की वैध मुद्रा नहीं है।',
    'Unable to verify whether the note is real or fake from this image.':
        'इस चित्र से यह सत्यापित नहीं हो सका कि नोट असली है या नकली।',
    'Good Morning': 'सुप्रभात',
    'Good Afternoon': 'नमस्कार',
    'Good Evening': 'शुभ संध्या',
    'Registered Email': 'पंजीकृत ईमेल',
    'Send Reset Code': 'रीसेट कोड भेजें',
    '6-Digit Reset Code': '6 अंकों का रीसेट कोड',
    'Email Address': 'ईमेल पता',
    'Password': 'पासवर्ड',
    'Indian Mobile Number': 'भारतीय मोबाइल नंबर',
    'Date of Birth (YYYY-MM-DD)': 'जन्मतिथि (YYYY-MM-DD)',
    'Verify & Continue': 'सत्यापित करें और जारी रखें',
    'Save and continue': 'सहेजें और जारी रखें',
    'Password reset successfully! Log in to continue.':
        'पासवर्ड रीसेट हो गया है। जारी रखने के लिए लॉगिन करें।',
    'Confirm New Password': 'नया पासवर्ड दोबारा दर्ज करें',
    'Update Password': 'पासवर्ड अपडेट करें',
    'Full Name': 'पूरा नाम',
    'At least 8 characters': 'कम से कम 8 अक्षर',
    'Clear all history': 'पूरा इतिहास मिटाएँ',
    'Refresh history': 'इतिहास रीफ़्रेश करें',
    'Delete record': 'रिकॉर्ड हटाएँ',
    'Scan currency banknote': 'मुद्रा नोट स्कैन करें',
    '₹2000 Policy': '₹2000 नोट नीति',
    'Withdrawn note notice': 'चलन से वापस लिए गए नोट की सूचना',
    'How to Scan Currency': 'मुद्रा स्कैन कैसे करें',
    '₹2000 Note Status': '₹2000 नोट की स्थिति',
    'Mobile Number': 'मोबाइल नंबर',
    'Are you sure you want to log out of CurrencyAI?':
        'क्या आप CurrencyAI से लॉग आउट करना चाहते हैं?',
    'Edit Profile Information': 'प्रोफ़ाइल की जानकारी संपादित करें',
    'Log Out of CurrencyAI': 'CurrencyAI से लॉग आउट करें',
    'Back to home': 'होम पर जाएँ',
    'Capture banknote now': 'अभी नोट की तस्वीर लें',
    'OCR Numerals Identified': 'OCR से पहचाने गए अंक',
    'Scan Another Note': 'दूसरा नोट स्कैन करें',
    'Back to Home': 'होम पर जाएँ',
    'Delete CurrencyAI account?': 'CurrencyAI खाता हटाएँ?',
    'Confirm account deletion': 'खाता हटाने की पुष्टि करें',
    'Six-digit email code': 'छह अंकों का ईमेल कोड',
    'Delete permanently': 'स्थायी रूप से हटाएँ',
    'AI-Powered Indian Banknote Assistant': 'AI-संचालित भारतीय नोट सहायक',
    'Dictate your question': 'अपना सवाल बोलें',
    'Review your support ticket': 'अपने सहायता टिकट की समीक्षा करें',
    'Your name': 'आपका नाम',
    'Reply email': 'जवाब के लिए ईमेल',
    'Home screen.': 'होम स्क्रीन।',
    'History screen.': 'इतिहास स्क्रीन।',
    'Settings screen.': 'सेटिंग्स स्क्रीन।',
    'Profile screen.': 'प्रोफ़ाइल स्क्रीन।',
    'Opening currency camera.': 'मुद्रा कैमरा खुल रहा है।',
    'Opening scanner.': 'स्कैनर खुल रहा है।',
    'Opening history.': 'इतिहास खुल रहा है।',
    'Opening profile.': 'प्रोफ़ाइल खुल रही है।',
    'Opening settings.': 'सेटिंग्स खुल रही हैं।',
    'Opening support.': 'सहायता खुल रही है।',
    "Instant Indian Banknote Recognition": "भारतीय नोटों की तुरंत पहचान",
    "Fast, on-device AI model accurately recognizes ₹10, ₹20, ₹50, ₹100, ₹200, and ₹500 currency notes even offline.": "तेज़, डिवाइस पर चलने वाला AI मॉडल ऑफ़लाइन भी ₹10, ₹20, ₹50, ₹100, ₹200 और ₹500 के नोट पहचानता है।",
    "Designed for Visually Impaired Users":
        "दृष्टिबाधित लोगों के लिए बनाया गया",
    "Built-in voice narration, TalkBack semantics, high-contrast typography, and tactile haptic feedback assist every step.": "आवाज़ में मार्गदर्शन, TalkBack सहायता, स्पष्ट अक्षर और कंपन हर चरण में मदद करते हैं।",
    "Secondary Security Analysis": "अतिरिक्त सुरक्षा जाँच",
    "Automated visual analysis evaluates microprinting and security features to help you detect suspicious or invalid notes.": "स्वचालित दृश्य जाँच माइक्रोप्रिंट और सुरक्षा विशेषताओं को देखकर संदिग्ध या अमान्य नोट पहचानने में मदद करती है।",
    "TalkBack & TTS": "TalkBack और आवाज़",
    "Security Verification": "सुरक्षा जाँच",
    "Change email address": "ईमेल पता बदलें",
    "Completing secure sign-in…": "सुरक्षित साइन-इन पूरा हो रहा है…",
    "This will delete all your scan records permanently.":
        "इससे आपके सभी स्कैन रिकॉर्ड हमेशा के लिए मिट जाएंगे।",
    "Reply will be sent to {email}.": "जवाब इस ईमेल पर भेजा जाएगा: {email}",
    "Enter the email code sent to {email}.":
        "{email} पर भेजा गया ईमेल कोड दर्ज करें।",
    "Home tab": "होम टैब",
    "History tab": "इतिहास टैब",
    "Settings tab": "सेटिंग्स टैब",
    "Profile tab": "प्रोफ़ाइल टैब",
    "Opening currency scanner.": "मुद्रा स्कैनर खुल रहा है।",
    "Opening scan.": "स्कैन खुल रहा है।",
    "Currency scanner. Hold one banknote in front of the rear camera.":
        "मुद्रा स्कैनर। पीछे के कैमरे के सामने एक नोट रखें।",
    "Scan result. The denomination and visual security assessment are shown here.": "स्कैन का परिणाम। यहाँ नोट का मूल्यवर्ग और दृश्य सुरक्षा जाँच दिखाई जाती है।",
    "Scan history. Explore your previous scans.":
        "स्कैन इतिहास। अपने पिछले स्कैन देखें।",
    "Settings and accessibility.": "सेटिंग्स और सुगम्यता।",
    "Profile and account details.": "प्रोफ़ाइल और खाते की जानकारी।",
    "Customer care. Ask CurrencyAI about scanning, your account, accessibility, or privacy.": "ग्राहक सहायता। स्कैन, खाते, सुगम्यता या गोपनीयता के बारे में CurrencyAI से पूछें।",
    "Create your CurrencyAI account.": "अपना CurrencyAI खाता बनाएँ।",
    "Welcome to CurrencyAI. Log in or create an account.":
        "CurrencyAI में आपका स्वागत है। लॉग इन करें या खाता बनाएँ।",
    "Welcome to CurrencyAI. Accessible currency recognition.":
        "CurrencyAI में आपका स्वागत है। सभी के लिए सुलभ मुद्रा पहचान।",
    "Welcome to CurrencyAI. Choose Log In if you have an account, or Sign Up to create one.": "CurrencyAI में आपका स्वागत है। खाता होने पर लॉग इन करें, अन्यथा नया खाता बनाएँ।",
    "Log in. Enter your email address and password.":
        "लॉग इन करें। अपना ईमेल पता और पासवर्ड दर्ज करें।",
    "Forgot password. Enter your registered email address to receive a recovery code.":
        "पासवर्ड भूल गए? रिकवरी कोड पाने के लिए अपना पंजीकृत ईमेल दर्ज करें।",
    "Recovery code sent. Enter the six-digit code.":
        "रिकवरी कोड भेज दिया गया है। छह अंकों का कोड दर्ज करें।",
    "Verification successful. Welcome to CurrencyAI.":
        "सत्यापन सफल। CurrencyAI में आपका स्वागत है।",
    "A new six-digit verification code has been sent.":
        "नया छह अंकों का सत्यापन कोड भेज दिया गया है।",
    "Profile updated successfully.": "प्रोफ़ाइल सफलतापूर्वक अपडेट की गई।",
    "Currency scanner ready. Hold one currency note in front of the rear camera. Choose Capture note or Hands-free countdown.": "मुद्रा स्कैनर तैयार है। पीछे के कैमरे के सामने एक नोट रखें। तस्वीर लेने या हैंड्स-फ़्री काउंटडाउन चुनें।",
    "No camera available on this device.": "इस डिवाइस पर कैमरा उपलब्ध नहीं है।",
    "Camera permission required or camera in use.": "कैमरे की अनुमति दें या जाँचें कि कैमरा किसी अन्य ऐप में उपयोग तो नहीं हो रहा।",
    "The selected file could not be opened. Choose an image or one-page PDF under 12 megabytes.": "चुनी गई फ़ाइल नहीं खुली। 12 मेगाबाइट से छोटी तस्वीर या एक पेज की PDF चुनें।",
    "Failed to capture picture. Please try again.":
        "तस्वीर नहीं ली जा सकी। फिर कोशिश करें।",
    "Flashlight on": "फ़्लैशलाइट चालू",
    "Flashlight off": "फ़्लैशलाइट बंद",
    "Repeating scanning instructions.":
        "स्कैन के निर्देश फिर से सुनाए जा रहे हैं।",
    "₹2000 denomination notes are officially withdrawn from circulation by RBI and are flagged as unsupported.": "RBI ने ₹2000 के नोट चलन से वापस ले लिए हैं, इसलिए CurrencyAI इन्हें असमर्थित बताता है।",
    "Voice message added. Review it and send when ready.":
        "आवाज़ से लिखा संदेश जोड़ दिया गया है। जाँचकर तैयार होने पर भेजें।",
    "Speech input is unavailable. Check microphone permission and try again.": "आवाज़ से लिखना उपलब्ध नहीं है। माइक्रोफ़ोन की अनुमति जाँचकर फिर कोशिश करें।",
    "Scan history. Explore previous scans individually. Choose Refresh to update.":
        "स्कैन इतिहास। पिछले स्कैन देखें। अपडेट करने के लिए रिफ़्रेश चुनें।",
    "Opening home.": "होम खुल रहा है।",
    "Stop listening": "सुनना बंद करें",
    "Voice commands": "आवाज़ के निर्देश",
    "Stop listening for a voice command": "आवाज़ का निर्देश सुनना बंद करें",
    "Speak a CurrencyAI command": "CurrencyAI \u0915\u094b \u0928\u093f\u0930\u094d\u0926\u0947\u0936 \u092c\u094b\u0932\u0947\u0902",
    "Enter Verification Code": "\u0938\u0924\u094d\u092f\u093e\u092a\u0928 \u0915\u094b\u0921 \u0926\u0930\u094d\u091c \u0915\u0930\u0947\u0902",
    "Set New Password": "\u0928\u092f\u093e \u092a\u093e\u0938\u0935\u0930\u094d\u0921 \u0938\u0947\u091f \u0915\u0930\u0947\u0902",
    "OR CONTINUE WITH": "\u092f\u093e \u0907\u0938\u0915\u0947 \u0938\u093e\u0925 \u091c\u093e\u0930\u0940 \u0930\u0916\u0947\u0902",
    "Speech language ready.": "\u092d\u093e\u0937\u0923 \u0915\u0940 \u092d\u093e\u0937\u093e \u0924\u0948\u092f\u093e\u0930 \u0939\u0948\u0964",
  };
  static const Map<String, String> _bn = {
    'Home': 'হোম',
    'Scan': 'স্ক্যান',
    'History': 'ইতিহাস',
    'Settings': 'সেটিংস',
    'Profile': 'প্রোফাইল',
    'Appearance': 'চেহারা',
    'Support': 'সহায়তা',
    'Account': 'অ্যাকাউন্ট',
    'Voice & Accessibility': 'কথা ও অ্যাক্সেসিবিলিটি',
    'Scan Currency': 'মুদ্রা স্ক্যান করুন',
    'Settings & Accessibility': 'সেটিংস ও অ্যাক্সেসিবিলিটি',
    'Help & Support': 'সহায়তা ও সমর্থন',
    'Delete Account': 'অ্যাকাউন্ট মুছুন',
    'Spoken Voice Guidance': 'কথ্য নির্দেশনা',
    'Speech Speed': 'কথার গতি',
    'Haptic Feedback': 'কম্পন প্রতিক্রিয়া',
    'Reduced Motion': 'কম অ্যানিমেশন',
    'Language': 'ভাষা',
    'App and voice language': 'অ্যাপ ও কথার ভাষা',
    'English': 'ইংরেজি',
    'हिन्दी': 'হিন্দি',
    'বাংলা': 'বাংলা',
    'System Default': 'সিস্টেমের ডিফল्ट',
    'Light Theme': 'লাইট থিম',
    'Dark Theme': 'ডার্ক থিম',
    'Language changed to Hindi.':
        'অ্যাপ ও কথার ভাষা হিন্দিতে পরিবর্তন করা হয়েছে।',
    'Language changed to Bengali.':
        'অ্যাপ ও কথার ভাষা বাংলায় পরিবর্তন করা হয়েছে।',
    'Language changed to English.':
        'অ্যাপ ও কথার ভাষা ইংরেজিতে পরিবর্তন করা হয়েছে।',
    'Hindi or Bengali speech data is unavailable on this device. Install the selected language in Android Text-to-speech settings.': 'এই ডিভাইসে নির্বাচিত ভাষার কথার ডেটা নেই। Android Text-to-speech সেটিংসে ভাষাটি ইনস্টল করুন।',
    'Voice Ready': 'কথা প্রস্তুত',
    'On-Device AI': 'ডিভাইসের AI',
    'Recognize Indian Currency': 'ভারতীয় মুদ্রা চিনুন',
    'Scan Now': 'এখনই স্ক্যান',
    'Supported Banknotes': 'সমর্থিত নোট',
    'Features & Tools': 'বৈশিষ্ট্য ও টুল',
    'How to Scan': 'কীভাবে স্ক্যান করবেন',
    'Tips for accurate detection': 'সঠিক শনাক্তের পরামর্শ',
    'Recent Scans': 'সাম্প্রতিক স্ক্যান',
    'View All': 'সব দেখুন',
    'No scans recorded yet': 'এখনও কোনও স্ক্যান নেই',
    'Scan your first note using the button above.':
        'উপরের বোতাম দিয়ে প্রথম নোটটি স্ক্যান করুন।',
    'Understood': 'বুঝেছি',
    'Close': 'বন্ধ করুন',
    'Camera Scanner': 'ক্যামেরা স্ক্যানার',
    'Retry Permission': 'অনুমতি আবার চেষ্টা করুন',
    'Tap to cancel': 'বাতিল করতে ট্যাপ করুন',
    'Hold note horizontal': 'নোটটি সোজা রাখুন',
    'Choose image or one-page PDF': 'ছবি বা এক পাতার PDF বেছে নিন',
    'IMAGE ANALYSIS': 'ছবি বিশ্লেষণ',
    'Reading visible details': 'দেখা যাচ্ছে এমন তথ্য পড়া হচ্ছে',
    'Analyzing banknote': 'নোট বিশ্লেষণ করা হচ্ছে',
    'Recognition Result': 'শনাক্তকরণের ফলাফল',
    'Denomination identified': 'মূল্যমান শনাক্ত হয়েছে',
    'Currency Note Assessment': 'নোটের মূল্যায়ন',
    'Delete Scan Record': 'স্ক্যান রেকর্ড মুছুন',
    'Cancel': 'বাতিল',
    'Delete': 'মুছুন',
    'Clear All History': 'সম্পূর্ণ ইতিহাস মুছুন',
    'Clear All': 'সব মুছুন',
    'Scan History': 'স্ক্যান ইতিহাস',
    'No Scans Yet': 'এখনও কোনও স্ক্যান নেই',
    'Update Profile': 'প্রোফাইল আপডেট',
    'Save': 'সংরক্ষণ করুন',
    'Log Out': 'লগ আউট',
    'My Profile': 'আমার প্রোফাইল',
    'Create Account': 'অ্যাকাউন্ট তৈরি করুন',
    'Join CurrencyAI': 'CurrencyAI-তে যোগ দিন',
    'Already have an account?': 'আগে থেকেই অ্যাকাউন্ট আছে?',
    'Welcome Back': 'আবার স্বাগতম',
    'Sign in to access your scan history and personalized preferences.':
        'স্ক্যান ইতিহাস ও ব্যক্তিগত পছন্দ দেখতে সাইন ইন করুন।',
    'Forgot Password?': 'পাসওয়ার্ড ভুলে গেছেন?',
    'Don\'t have an account?': 'অ্যাকাউন্ট নেই?',
    'Sign Up': 'সাইন আপ',
    'Reset Password': 'পাসওয়ার্ড রিসেট',
    'Secure sign-in': 'নিরাপদ সাইন-ইন',
    'Continue to login': 'লগইনে যান',
    'Verify Code': 'কোড যাচাই করুন',
    'Complete your profile': 'প্রোফাইল সম্পূর্ণ করুন',
    'A couple of details are required': 'কিছু তথ্য প্রয়োজন',
    'Indian mobile number': 'ভারতীয় মোবাইল নম্বর',
    'Date of birth (YYYY-MM-DD)': 'জন্মতারিখ (YYYY-MM-DD)',
    'New Password': 'নতুন পাসওয়ার্ড',
    'Skip': 'এড়িয়ে যান',
    'Get Started': 'শুরু করুন',
    'Continue': 'এগিয়ে যান',
    'Intelligent Currency Assistant': 'বুদ্ধিমান মুদ্রা সহায়ক',
    'Smart Recognition at Your Fingertips': 'সহজ ও স্মার্ট শনাক্তকরণ',
    'Log In': 'লগ ইন',
    'Ask CurrencyAI': 'CurrencyAI-কে জিজ্ঞাসা করুন',
    'Your question': 'আপনার প্রশ্ন',
    'Describe what you need help with': 'কী সাহায্য দরকার তা লিখুন',
    'Send question': 'প্রশ্ন পাঠান',
    'Keep chatting': 'কথোপকথন চালিয়ে যান',
    'Listening now. Say a CurrencyAI command.':
        'আমি শুনছি। CurrencyAI-কে নির্দেশ বলুন।',
    'I did not hear a command. Tap the microphone and try again.':
        'কোনও নির্দেশ শুনতে পাইনি। মাইক্রোফোনে ট্যাপ করে আবার বলুন।',
    'Microphone unavailable. Check microphone permission and try again.':
        'মাইক্রোফোন পাওয়া যাচ্ছে না। অনুমতি পরীক্ষা করে আবার চেষ্টা করুন।',
    'I did not recognize that command. Try saying scan currency, open history, or help and support.':
        'নির্দেশটি বুঝতে পারিনি। মুদ্রা স্ক্যান, ইতিহাস খুলুন বা সহায়তা বলুন।',
    'Open the currency scanner first.': 'আগে মুদ্রা স্ক্যানার খুলুন।',
    'Voice guidance enabled.': 'কথ্য নির্দেশনা চালু হয়েছে।',
    'Speech speed set.': 'কথার গতি বদলানো হয়েছে।',
    'REAL': 'আসল',
    'FAKE': 'নকল',
    'SPECIMEN': 'নমুনা',
    'UNABLE_TO_VERIFY': 'যাচাই করা যায়নি',
    'HIGH': 'উচ্চ',
    'MODERATE': 'মাঝারি',
    'LOW': 'কম',
    'Multiple Notes Detected': 'একাধিক নোট শনাক্ত হয়েছে',
    'Uncertain Recognition': 'শনাক্তকরণ নিশ্চিত নয়',
    'No Banknote Detected': 'কোনও নোট শনাক্ত হয়নি',
    'Model Unavailable': 'মডেল পাওয়া যাচ্ছে না',
    'Image Needs Adjustment': 'ছবিতে পরিবর্তন প্রয়োজন',
    'Scanning Result': 'স্ক্যানের ফলাফল',
    'Analyzing note features.': 'নোটের বৈশিষ্ট্য বিশ্লেষণ করা হচ্ছে।',
    'Camera access is needed to scan currency.':
        'মুদ্রা স্ক্যান করতে ক্যামেরার অনুমতি প্রয়োজন।',
    'Hold steady. Capture in five seconds.':
        'স্থির রাখুন। পাঁচ সেকেন্ডে ছবি তোলা হবে।',
    'Countdown cancelled.': 'কাউন্টডাউন বাতিল হয়েছে।',
    'Image selected. Analyzing the note.':
        'ছবি নির্বাচন হয়েছে। নোট বিশ্লেষণ করা হচ্ছে।',
    'Capturing note. Analyzing now.':
        'নোটের ছবি তোলা হচ্ছে। এখন বিশ্লেষণ চলছে।',
    'An error occurred during recognition. Please try scanning again.':
        'শনাক্তকরণে ত্রুটি হয়েছে। আবার স্ক্যান করুন।',
    'You have been logged out.': 'আপনি লগ আউট করেছেন।',
    'Record deleted.': 'রেকর্ড মুছে ফেলা হয়েছে।',
    'All history records cleared.': 'ইতিহাসের সব রেকর্ড মুছে ফেলা হয়েছে।',
    'History refreshed.': 'ইতিহাস রিফ্রেশ হয়েছে।',
    'Multiple currency notes detected. Please scan one note at a time.':
        'একাধিক নোট শনাক্ত হয়েছে। একবারে একটি নোট স্ক্যান করুন।',
    'No currency note detected. Please place an Indian currency note in view.':
        'কোনও মুদ্রার নোট শনাক্ত হয়নি। ভারতীয় নোটটি ক্যামেরার সামনে রাখুন।',
    'Scanning completed.': 'স্ক্যান সম্পন্ন হয়েছে।',
    'The image needs better light, detail, or framing. Please scan the note again.':
        'ছবিতে আরও আলো, স্পষ্টতা বা ভালো ফ্রেম দরকার। আবার স্ক্যান করুন।',
    'Could not verify note denomination with certainty. Please adjust lighting and hold steady.':
        'নোটের মূল্য নিশ্চিতভাবে যাচাই করা যায়নি। আলো ঠিক করে স্থির রাখুন।',
    'Why: ': 'কারণ:',
    'Why Specimen?': 'এটি নমুনা কেন?',
    'The printed CHILDREN BANK marking identifies this as a novelty note, not circulating currency.': 'মুদ্রিত CHILDREN BANK চিহ্নটি এটিকে প্রচলিত মুদ্রার বদলে একটি খেলনা নোট হিসেবে চিহ্নিত করে।',
    'Automated visual assessment — not a legal guarantee of authenticity.':
        'স্বয়ংক্রিয় দৃশ্য মূল্যায়ন — আসল হওয়ার আইনি নিশ্চয়তা নয়।',
    'Automated visual assessment, not a guarantee of authenticity.':
        'স্বয়ংক্রিয় দৃশ্য মূল্যায়ন; আসল হওয়ার নিশ্চয়তা নয়।',
    'REAL. The visible features appear consistent with the note design.':
        'আসল। দৃশ্যমান বৈশিষ্ট্য নোটের নকশার সঙ্গে মেলে।',
    'FAKE. Suspicious visual features were detected.':
        'নকল। সন্দেহজনক দৃশ্য বৈশিষ্ট্য পাওয়া গেছে।',
    'Specimen or sample note. It is not valid circulating currency.':
        'নমুনা নোট। এটি চলতি বৈধ মুদ্রা নয়।',
    'Unable to verify whether the note is real or fake from this image.':
        'এই ছবি থেকে নোটটি আসল না নকল যাচাই করা যায়নি।',
    'Good Morning': 'সুপ্রভাত',
    'Good Afternoon': 'শুভ অপরাহ্ণ',
    'Good Evening': 'শুভ সন্ধ্যা',
    'Registered Email': 'নিবন্ধিত ইমেল',
    'Send Reset Code': 'রিসেট কোড পাঠান',
    '6-Digit Reset Code': '৬ সংখ্যার রিসেট কোড',
    'Email Address': 'ইমেল ঠিকানা',
    'Password': 'পাসওয়ার্ড',
    'Indian Mobile Number': 'ভারতীয় মোবাইল নম্বর',
    'Date of Birth (YYYY-MM-DD)': 'জন্মতারিখ (YYYY-MM-DD)',
    'Verify & Continue': 'যাচাই করে এগিয়ে যান',
    'Save and continue': 'সংরক্ষণ করে এগিয়ে যান',
    'Password reset successfully! Log in to continue.':
        'পাসওয়ার্ড রিসেট হয়েছে। এগোতে লগ ইন করুন।',
    'Confirm New Password': 'নতুন পাসওয়ার্ড নিশ্চিত করুন',
    'Update Password': 'পাসওয়ার্ড আপডেট করুন',
    'Full Name': 'পুরো নাম',
    'At least 8 characters': 'কমপক্ষে ৮টি অক্ষর',
    'Clear all history': 'সম্পূর্ণ ইতিহাস মুছুন',
    'Refresh history': 'ইতিহাস রিফ্রেশ করুন',
    'Delete record': 'রেকর্ড মুছুন',
    'Scan currency banknote': 'মুদ্রার নোট স্ক্যান করুন',
    '₹2000 Policy': '₹2000 নোট নীতি',
    'Withdrawn note notice': 'চলাচল থেকে প্রত্যাহার করা নোটের তথ্য',
    'How to Scan Currency': 'মুদ্রা কীভাবে স্ক্যান করবেন',
    '₹2000 Note Status': '₹2000 নোটের অবস্থা',
    'Mobile Number': 'মোবাইল নম্বর',
    'Are you sure you want to log out of CurrencyAI?':
        'আপনি কি CurrencyAI থেকে লগ আউট করতে চান?',
    'Edit Profile Information': 'প্রোফাইলের তথ্য সম্পাদনা',
    'Log Out of CurrencyAI': 'CurrencyAI থেকে লগ আউট',
    'Back to home': 'হোমে ফিরে যান',
    'Capture banknote now': 'এখন নোটের ছবি তুলুন',
    'OCR Numerals Identified': 'OCR-এ শনাক্ত সংখ্যা',
    'Scan Another Note': 'অন্য নোট স্ক্যান করুন',
    'Back to Home': 'হোমে ফিরে যান',
    'Delete CurrencyAI account?': 'CurrencyAI অ্যাকাউন্ট মুছবেন?',
    'Confirm account deletion': 'অ্যাকাউন্ট মোছা নিশ্চিত করুন',
    'Six-digit email code': 'ছয় সংখ্যার ইমেল কোড',
    'Delete permanently': 'স্থায়ীভাবে মুছুন',
    'AI-Powered Indian Banknote Assistant': 'AI-চালিত ভারতীয় নোট সহায়ক',
    'Dictate your question': 'আপনার প্রশ্ন বলুন',
    'Review your support ticket': 'আপনার সহায়তা টিকিট পর্যালোচনা করুন',
    'Your name': 'আপনার নাম',
    'Reply email': 'উত্তরের ইমেল',
    'Home screen.': 'হোম স্ক্রিন।',
    'History screen.': 'ইতিহাস স্ক্রিন।',
    'Settings screen.': 'সেটিংস স্ক্রিন।',
    'Profile screen.': 'প্রোফাইল স্ক্রিন।',
    'Opening currency camera.': 'মুদ্রার ক্যামেরা খুলছে।',
    'Opening scanner.': 'স্ক্যানার খুলছে।',
    'Opening history.': 'ইতিহাস খুলছে।',
    'Opening profile.': 'প্রোফাইল খুলছে।',
    'Opening settings.': 'সেটিংস খুলছে।',
    'Opening support.': 'সহায়তা খুলছে।',
    "Instant Indian Banknote Recognition": "ভারতীয় নোট তাৎক্ষণিকভাবে চিনুন",
    "Fast, on-device AI model accurately recognizes ₹10, ₹20, ₹50, ₹100, ₹200, and ₹500 currency notes even offline.": "দ্রুত, ডিভাইসে চলা AI মডেল অফলাইনেও ₹১০, ₹২০, ₹৫০, ₹১০০, ₹২০০ এবং ₹৫০০ নোট শনাক্ত করে।",
    "Designed for Visually Impaired Users":
        "দৃষ্টিপ্রতিবন্ধী ব্যবহারকারীদের জন্য তৈরি",
    "Built-in voice narration, TalkBack semantics, high-contrast typography, and tactile haptic feedback assist every step.": "ভয়েস নির্দেশনা, TalkBack, স্পষ্ট লেখা ও কম্পন প্রতিটি ধাপে সাহায্য করে।",
    "Secondary Security Analysis": "অতিরিক্ত নিরাপত্তা বিশ্লেষণ",
    "Automated visual analysis evaluates microprinting and security features to help you detect suspicious or invalid notes.": "স্বয়ংক্রিয় দৃশ্য বিশ্লেষণ মাইক্রোপ্রিন্ট ও নিরাপত্তা বৈশিষ্ট্য দেখে সন্দেহজনক বা অবৈধ নোট শনাক্ত করতে সাহায্য করে।",
    "TalkBack & TTS": "TalkBack ও ভয়েস",
    "Security Verification": "নিরাপত্তা যাচাই",
    "Change email address": "ইমেল ঠিকানা পরিবর্তন করুন",
    "Completing secure sign-in…": "নিরাপদ সাইন-ইন সম্পন্ন হচ্ছে…",
    "This will delete all your scan records permanently.":
        "এতে আপনার সব স্ক্যান রেকর্ড স্থায়ীভাবে মুছে যাবে।",
    "Reply will be sent to {email}.": "উত্তর এই ইমেলে পাঠানো হবে: {email}",
    "Enter the email code sent to {email}.": "{email}-এ পাঠানো ইমেল কোড লিখুন।",
    "Home tab": "হোম ট্যাব",
    "History tab": "ইতিহাস ট্যাব",
    "Settings tab": "সেটিংস ট্যাব",
    "Profile tab": "প্রোফাইল ট্যাব",
    "Opening currency scanner.": "মুদ্রা স্ক্যানার খুলছে।",
    "Opening scan.": "স্ক্যান খুলছে।",
    "Currency scanner. Hold one banknote in front of the rear camera.":
        "মুদ্রা স্ক্যানার। পেছনের ক্যামেরার সামনে একটি নোট ধরুন।",
    "Scan result. The denomination and visual security assessment are shown here.": "স্ক্যানের ফল। এখানে নোটের মূল্যমান ও দৃশ্যগত নিরাপত্তা যাচাই দেখা যাবে।",
    "Scan history. Explore your previous scans.":
        "স্ক্যানের ইতিহাস। আগের স্ক্যানগুলি দেখুন।",
    "Settings and accessibility.": "সেটিংস ও অ্যাক্সেসিবিলিটি।",
    "Profile and account details.": "প্রোফাইল ও অ্যাকাউন্টের তথ্য।",
    "Customer care. Ask CurrencyAI about scanning, your account, accessibility, or privacy.": "গ্রাহক সহায়তা। স্ক্যান, অ্যাকাউন্ট, অ্যাক্সেসিবিলিটি বা গোপনীয়তা সম্পর্কে CurrencyAI-কে জিজ্ঞাসা করুন।",
    "Create your CurrencyAI account.": "আপনার CurrencyAI অ্যাকাউন্ট তৈরি করুন।",
    "Welcome to CurrencyAI. Log in or create an account.":
        "CurrencyAI-তে স্বাগতম। লগ ইন করুন অথবা অ্যাকাউন্ট তৈরি করুন।",
    "Welcome to CurrencyAI. Accessible currency recognition.":
        "CurrencyAI-তে স্বাগতম। সবার জন্য সহজ মুদ্রা শনাক্তকরণ।",
    "Welcome to CurrencyAI. Choose Log In if you have an account, or Sign Up to create one.": "CurrencyAI-তে স্বাগতম। অ্যাকাউন্ট থাকলে লগ ইন করুন, নইলে নতুন অ্যাকাউন্ট তৈরি করুন।",
    "Log in. Enter your email address and password.":
        "লগ ইন করুন। ইমেল ঠিকানা ও পাসওয়ার্ড লিখুন।",
    "Forgot password. Enter your registered email address to receive a recovery code.":
        "পাসওয়ার্ড ভুলে গেছেন? পুনরুদ্ধার কোড পেতে নিবন্ধিত ইমেল লিখুন।",
    "Recovery code sent. Enter the six-digit code.":
        "পুনরুদ্ধার কোড পাঠানো হয়েছে। ছয় সংখ্যার কোড লিখুন।",
    "Verification successful. Welcome to CurrencyAI.":
        "যাচাই সফল হয়েছে। CurrencyAI-তে স্বাগতম।",
    "A new six-digit verification code has been sent.":
        "নতুন ছয় সংখ্যার যাচাইকরণ কোড পাঠানো হয়েছে।",
    "Profile updated successfully.": "প্রোফাইল সফলভাবে আপডেট হয়েছে।",
    "Currency scanner ready. Hold one currency note in front of the rear camera. Choose Capture note or Hands-free countdown.": "মুদ্রা স্ক্যানার প্রস্তুত। পেছনের ক্যামেরার সামনে একটি নোট ধরুন। ছবি তুলুন অথবা হ্যান্ডস-ফ্রি কাউন্টডাউন বেছে নিন।",
    "No camera available on this device.": "এই ডিভাইসে ক্যামেরা নেই।",
    "Camera permission required or camera in use.": "ক্যামেরার অনুমতি দিন অথবা দেখুন অন্য অ্যাপে ক্যামেরা ব্যবহার হচ্ছে কি না।",
    "The selected file could not be opened. Choose an image or one-page PDF under 12 megabytes.": "নির্বাচিত ফাইল খোলা যায়নি। ১২ মেগাবাইটের কম আকারের ছবি বা এক পাতার PDF বেছে নিন।",
    "Failed to capture picture. Please try again.":
        "ছবি তোলা যায়নি। আবার চেষ্টা করুন।",
    "Flashlight on": "ফ্ল্যাশ চালু",
    "Flashlight off": "ফ্ল্যাশ বন্ধ",
    "Repeating scanning instructions.": "স্ক্যানের নির্দেশ আবার বলা হচ্ছে।",
    "₹2000 denomination notes are officially withdrawn from circulation by RBI and are flagged as unsupported.": "RBI ₹২০০০ নোট প্রচলন থেকে প্রত্যাহার করেছে, তাই CurrencyAI এগুলিকে অসমর্থিত দেখায়।",
    "Voice message added. Review it and send when ready.":
        "ভয়েস থেকে লেখা বার্তা যোগ হয়েছে। দেখে নিয়ে প্রস্তুত হলে পাঠান।",
    "Speech input is unavailable. Check microphone permission and try again.": "ভয়েস ইনপুট পাওয়া যাচ্ছে না। মাইক্রোফোনের অনুমতি পরীক্ষা করে আবার চেষ্টা করুন।",
    "Scan history. Explore previous scans individually. Choose Refresh to update.": "স্ক্যানের ইতিহাস। আগের স্ক্যানগুলি দেখুন। আপডেট করতে রিফ্রেশ বেছে নিন।",
    "Opening home.": "হোম খুলছে।",
    "Stop listening": "শোনা বন্ধ করুন",
    "Voice commands": "ভয়েস নির্দেশ",
    "Stop listening for a voice command": "ভয়েস নির্দেশ শোনা বন্ধ করুন",
    "Speak a CurrencyAI command": "CurrencyAI-\u0995\u09c7 \u09a8\u09bf\u09b0\u09cd\u09a6\u09c7\u09b6 \u09ac\u09b2\u09c1\u09a8",
    "Enter Verification Code": "\u09af\u09be\u099a\u09be\u0987\u0995\u09b0\u09a3 \u0995\u09cb\u09a1 \u09b2\u09bf\u0996\u09c1\u09a8",
    "Set New Password": "\u09a8\u09a4\u09c1\u09a8 \u09aa\u09be\u09b8\u0993\u09af\u09bc\u09be\u09b0\u09cd\u09a1 \u09b8\u09c7\u099f \u0995\u09b0\u09c1\u09a8",
    "OR CONTINUE WITH": "\u0985\u09a5\u09ac\u09be \u098f\u09b0 \u09ae\u09be\u09a7\u09cd\u09af\u09ae\u09c7 \u098f\u0997\u09bf\u09af\u09bc\u09c7 \u09af\u09be\u09a8",
    "Speech language ready.": "\u0995\u09a5\u09be\u09b0 \u09ad\u09be\u09b7\u09be \u09aa\u09cd\u09b0\u09b8\u09cd\u09a4\u09c1\u09a4\u0964",
  };
  static String t(String source) {
    if (_language == 'en') return source;
    return (_language == 'hi' ? _hi : _bn)[source] ??
        _greeting(source) ??
        source;
  }

  static String? _greeting(String source) {
    final m = RegExp(
      r'^(Good morning|Good afternoon|Good evening)(?:, ([^.]+))?\.(.*)$',
    ).firstMatch(source);
    if (m == null) return null;
    final salute = _language == 'hi'
        ? (m.group(1) == 'Good morning'
              ? 'सुप्रभात'
              : m.group(1) == 'Good afternoon'
              ? 'नमस्कार'
              : 'शुभ संध्या')
        : (m.group(1) == 'Good morning'
              ? 'সুপ্রভাত'
              : m.group(1) == 'Good afternoon'
              ? 'শুভ অপরাহ্ণ'
              : 'শুভ সন্ধ্যা');
    final name = m.group(2);
    var rest = m.group(3) ?? '';
    if (_language == 'hi') {
      rest = rest
          .replaceFirst(
            ' Welcome back to CurrencyAI.',
            ' CurrencyAI में आपका स्वागत है।',
          )
          .replaceFirst(
            ' Choose Scan Currency to identify a banknote.',
            ' नोट पहचानने के लिए मुद्रा स्कैन चुनें।',
          )
          .replaceFirst(
            ' With TalkBack, double tap to activate.',
            ' TalkBack के साथ सक्रिय करने के लिए दो बार टैप करें।',
          );
    } else {
      rest = rest
          .replaceFirst(
            ' Welcome back to CurrencyAI.',
            ' CurrencyAI-তে আবার স্বাগতম।',
          )
          .replaceFirst(
            ' Choose Scan Currency to identify a banknote.',
            ' নোট চিনতে মুদ্রা স্ক্যান বেছে নিন।',
          )
          .replaceFirst(
            ' With TalkBack, double tap to activate.',
            ' TalkBack দিয়ে সক্রিয় করতে দুবার ট্যাপ করুন।',
          );
    }
    return salute + (name == null ? '' : ', ' + name) + '.' + rest;
  }
}
