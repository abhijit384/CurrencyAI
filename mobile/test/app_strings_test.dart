import 'package:flutter_test/flutter_test.dart';
import 'package:currencyai_flutter/core/localization/app_strings.dart';

void main() {
  tearDown(() => AppStrings.updateLanguage('en'));

  test('selecting Hindi localizes common app text and speech', () {
    AppStrings.updateLanguage('hi');

    expect(AppStrings.t('Home'), 'होम');
    expect(AppStrings.t('Why Specimen?'), 'यह नमूना क्यों है?');
    expect(
      AppStrings.t('Listening now. Say a CurrencyAI command.'),
      'मैं सुन रहा हूँ। CurrencyAI को अपना निर्देश बोलें।',
    );
  });

  test('selecting Bengali localizes common app text and speech', () {
    AppStrings.updateLanguage('bn');

    expect(AppStrings.t('Scan'), 'স্ক্যান');
    expect(AppStrings.t('Why Specimen?'), 'এটি নমুনা কেন?');
    expect(
      AppStrings.t('Listening now. Say a CurrencyAI command.'),
      'আমি শুনছি। CurrencyAI-কে নির্দেশ বলুন।',
    );
  });

  test('personalized launch greeting preserves the account first name', () {
    AppStrings.updateLanguage('hi');
    expect(
      AppStrings.t(
        'Good morning, Abhijit. Welcome back to CurrencyAI. Choose Scan Currency to identify a banknote. With TalkBack, double tap to activate.',
      ),
      contains('Abhijit'),
    );
    expect(
      AppStrings.t(
        'Good morning, Abhijit. Welcome back to CurrencyAI. Choose Scan Currency to identify a banknote. With TalkBack, double tap to activate.',
      ),
      contains('सुप्रभात'),
    );
  });

  test('selected language reaches onboarding and voice command feedback', () {
    AppStrings.updateLanguage('hi');
    expect(
      AppStrings.t('Instant Indian Banknote Recognition'),
      'भारतीय नोटों की तुरंत पहचान',
    );
    expect(AppStrings.t('Get Started'), 'शुरू करें');
    expect(
      AppStrings.t(
        'I did not hear a command. Tap the microphone and try again.',
      ),
      contains('निर्देश'),
    );

    AppStrings.updateLanguage('bn');
    expect(
      AppStrings.t('Designed for Visually Impaired Users'),
      'দৃষ্টিপ্রতিবন্ধী ব্যবহারকারীদের জন্য তৈরি',
    );
    expect(AppStrings.t('Get Started'), 'শুরু করুন');
    expect(AppStrings.t('Opening settings.'), 'সেটিংস খুলছে।');
  });

  test('unknown dynamic/provider text remains unchanged', () {
    AppStrings.updateLanguage('bn');
    expect(
      AppStrings.t('A provider-specific explanation.'),
      'A provider-specific explanation.',
    );
  });
}
