import 'package:flutter/services.dart';

import 'storage_service.dart';

class HapticsService {
  static void light() {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.lightImpact();
  }

  static void medium() {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.mediumImpact();
  }

  static void heavy() {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.heavyImpact();
  }

  static void warning() {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.mediumImpact();
  }

  static void selection() {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.selectionClick();
  }

  static void vibrate() {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.vibrate();
  }

  static Future<void> successPattern() async {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.mediumImpact();
    await Future.delayed(const Duration(milliseconds: 100));
    HapticFeedback.heavyImpact();
  }

  static Future<void> errorPattern() async {
    if (!StorageService.instance.isHapticsEnabled()) return;
    HapticFeedback.heavyImpact();
    await Future.delayed(const Duration(milliseconds: 80));
    HapticFeedback.heavyImpact();
  }
}
