import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:currencyai_flutter/core/services/storage_service.dart';
import 'package:currencyai_flutter/main.dart';

void main() {
  setUp(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    SharedPreferences.setMockInitialValues({});
    await StorageService.instance.init();
  });

  testWidgets('CurrencyAIApp smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: CurrencyAIApp()));

    // Initial frame builds MaterialApp.router
    expect(find.byType(CurrencyAIApp), findsOneWidget);

    // Advance clock past the splash screen Future.delayed timer (1800ms)
    // Avoid pumpAndSettle() due to indeterminate CircularProgressIndicator
    await tester.pump(const Duration(milliseconds: 2000));
    await tester.pump();
  });
}
