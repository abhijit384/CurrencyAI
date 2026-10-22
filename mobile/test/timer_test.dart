import 'dart:async';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Camera Hands-Free Countdown Timer Tests', () {
    testWidgets(
      'Countdown timer ticks from 5 down to 1 and triggers capture at end',
      (WidgetTester tester) async {
        int secondsRemaining = 5;
        bool isCountingDown = true;
        bool captureTriggered = false;
        final List<int> spokenTicks = [];

        Timer? timer = Timer.periodic(const Duration(seconds: 1), (t) {
          if (secondsRemaining > 1) {
            secondsRemaining--;
            spokenTicks.add(secondsRemaining);
          } else {
            t.cancel();
            isCountingDown = false;
            captureTriggered = true;
          }
        });

        expect(secondsRemaining, 5);
        expect(isCountingDown, isTrue);
        expect(captureTriggered, isFalse);

        await tester.pump(const Duration(seconds: 1));
        expect(secondsRemaining, 4);
        expect(spokenTicks, [4]);
        expect(captureTriggered, isFalse);

        await tester.pump(const Duration(seconds: 1));
        expect(secondsRemaining, 3);
        expect(spokenTicks, [4, 3]);

        await tester.pump(const Duration(seconds: 2));
        expect(secondsRemaining, 1);
        expect(spokenTicks, [4, 3, 2, 1]);
        expect(captureTriggered, isFalse);

        await tester.pump(const Duration(seconds: 1));
        expect(isCountingDown, isFalse);
        expect(captureTriggered, isTrue);
        expect(timer.isActive, isFalse);
      },
    );

    testWidgets(
      'Countdown timer can be cancelled prematurely without triggering capture',
      (WidgetTester tester) async {
        int secondsRemaining = 5;
        bool isCountingDown = true;
        bool captureTriggered = false;

        Timer? timer = Timer.periodic(const Duration(seconds: 1), (t) {
          if (secondsRemaining > 1) {
            secondsRemaining--;
          } else {
            t.cancel();
            isCountingDown = false;
            captureTriggered = true;
          }
        });

        await tester.pump(const Duration(seconds: 2));
        expect(secondsRemaining, 3);
        expect(isCountingDown, isTrue);

        // Cancel timer
        timer.cancel();
        isCountingDown = false;
        secondsRemaining = 5;

        await tester.pump(const Duration(seconds: 5));
        expect(captureTriggered, isFalse);
        expect(secondsRemaining, 5);
        expect(isCountingDown, isFalse);
      },
    );
  });

  group('OTP Verification Resend Cooldown Timer Tests', () {
    testWidgets('Cooldown timer counts down 60 seconds and completes', (
      WidgetTester tester,
    ) async {
      int secondsRemaining = 60;
      Timer? timer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (secondsRemaining > 0) {
          secondsRemaining--;
        } else {
          t.cancel();
        }
      });

      expect(secondsRemaining, 60);

      await tester.pump(const Duration(seconds: 30));
      expect(secondsRemaining, 30);
      expect(timer.isActive, isTrue);

      await tester.pump(const Duration(seconds: 30));
      expect(secondsRemaining, 0);

      await tester.pump(const Duration(seconds: 1));
      expect(timer.isActive, isFalse);
    });
  });
}
