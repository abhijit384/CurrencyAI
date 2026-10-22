/// Small, deterministic command vocabulary for hands-free CurrencyAI controls.
class VoiceCommand {
  final String action;
  final String? route;

  const VoiceCommand._(this.action, {this.route});

  static VoiceCommand parse(String recognizedWords) {
    final text = recognizedWords
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9\u0900-\u097F\u0980-\u09FF ]'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();

    // Speech recognition often adds polite lead-ins or trailing filler. Reject
    // explicit negation first so "don't open history" never navigates.
    if (RegExp(r'\b(don t|do not|not|cannot|can t|never)\b').hasMatch(text)) {
      return const VoiceCommand._('unknown');
    }

    bool matches(List<String> phrases) => phrases.any((phrase) {
      final index = text.indexOf(phrase);
      if (index < 0) return false;
      final before = index == 0 ? '' : text[index - 1];
      final afterIndex = index + phrase.length;
      final after = afterIndex == text.length ? '' : text[afterIndex];
      return (before.isEmpty || before == ' ') &&
          (after.isEmpty || after == ' ');
    });

    if (matches(const [
      'scan currency',
      'scan a note',
      'open scanner',
      'open scan',
      'go to scan',
      'take me to scanner',
      'open currency camera',
      'currency scan',
      'scan a currency note',
      'মুদ্রা স্ক্যান',
      'স্ক্যান খুলুন',
      'মুদ্রা স্ক্যান করুন',
      'मुद्रा स्कैन',
      'स्कैन करें',
    ])) {
      return const VoiceCommand._('navigate', route: '/scan');
    }
    if (matches(const [
      'open history',
      'go to history',
      'scan history',
      'show history',
      'my scan history',
      'ইতিহাস খুলুন',
      'ইতিহাস দেখান',
      'इतिहास खोलें',
    ])) {
      return const VoiceCommand._('navigate', route: '/history');
    }
    if (matches(const [
      'open profile',
      'go to profile',
      'show profile',
      'my profile',
      'my account',
      'প্রোফাইল খুলুন',
      'প্রোফাইল দেখান',
      'प्रोफ़ाइल खोलें',
    ])) {
      return const VoiceCommand._('navigate', route: '/profile');
    }
    if (matches(const [
      'open settings',
      'go to settings',
      'show settings',
      'app preferences',
      'সেটিংস খুলুন',
      'সেটিংস দেখান',
      'सेटिंग खोलें',
    ])) {
      return const VoiceCommand._('navigate', route: '/settings');
    }
    if (matches(const [
      'help and support',
      'open support',
      'open customer care',
      'contact support',
      'need help',
      'customer care',
      'সহায়তা',
      'সাহায্য',
      'সাপোর্ট খুলুন',
      'सहायता',
      'मदद',
    ])) {
      return const VoiceCommand._('navigate', route: '/support');
    }
    if (matches(const [
      'go home',
      'open home',
      'home screen',
      'open dashboard',
      'go to dashboard',
      'হোম খুলুন',
      'হোমে যান',
      'होम खोलें',
      'होम पर जाएं',
    ])) {
      return const VoiceCommand._('navigate', route: '/home');
    }
    if (matches(const [
      'capture',
      'capture note',
      'take photo',
      'take a photo',
      'take a picture',
      'click photo',
      'scan now',
      'ছবি তুলুন',
      'ফটো তুলুন',
      'ছবি তুলুন এখন',
      'ছবি ক্যাপচার করুন',
      'फोटो लें',
      'फोटो खींचें',
      'तस्वीर लें',
      'कैप्चर',
    ])) {
      return const VoiceCommand._('capture');
    }
    if (matches(const [
      'turn on flash',
      'flash on',
      'torch on',
      'ফ্ল্যাশ চালু',
      'ফ্ল্যাশ অন',
      'फ्लैश चालू',
    ])) {
      return const VoiceCommand._('flash_on');
    }
    if (matches(const [
      'turn off flash',
      'flash off',
      'torch off',
      'ফ্ল্যাশ বন্ধ',
      'ফ্ল্যাশ অফ',
      'फ्लैश बंद',
    ])) {
      return const VoiceCommand._('flash_off');
    }
    if (matches(const [
      'start countdown',
      'hands free capture',
      'capture in five seconds',
      'কাউন্টডাউন শুরু',
      'টাইমার শুরু',
      'পাঁচ সেকেন্ড পরে ছবি তুলুন',
      'काउंटडाउन शुरू',
      'टाइमर शुरू',
    ])) {
      return const VoiceCommand._('countdown');
    }
    return const VoiceCommand._('unknown');
  }
}
