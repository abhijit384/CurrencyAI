import 'package:flutter/material.dart';

/// Premium CurrencyAI Color Palette
class AppColors {
  // CurrencyAI brand anchors and a cool, multi-colour accent system.
  static const Color primary = Color(0xFF0F5132); // Deep rich emerald
  static const Color primaryLight = Color(0xFF10B981); // Vibrant emerald
  static const Color primaryDark = Color(0xFF064E3B); // Deep forest green
  static const Color accent = Color(0xFF84CC16); // Fresh lime accent
  static const Color accentLight = Color(0xFFA3E635); // Bright lime
  static const Color mint = Color(0xFF34D399); // Soft mint
  static const Color sky = Color(0xFF48B8D2);
  static const Color blue = Color(0xFF5E83E5);
  static const Color violet = Color(0xFF9271DB);
  static const Color coral = Color(0xFFE77F83);
  static const Color amber = Color(0xFFE8AE4B);

  // Light Theme Surfaces
  static const Color backgroundLight = Color(
    0xFFF5F7F8,
  ); // Cool iOS-style porcelain
  static const Color surfaceLight = Color(0xFFFFFFFF);
  static const Color cardLight = Color(0xFFFFFFFF);
  static const Color cardBorderLight = Color(0xFFE2E8F0);

  // Dark Theme Surfaces
  static const Color backgroundDark = Color(
    0xFF0B1410,
  ); // Deep obsidian emerald
  static const Color surfaceDark = Color(0xFF13221B);
  static const Color cardDark = Color(0xFF1B2E25);
  static const Color cardBorderDark = Color(0xFF284438);

  // Text Colors
  static const Color textPrimaryLight = Color(0xFF0F172A); // Deep graphite
  static const Color textSecondaryLight = Color(0xFF475569); // Slate grey
  static const Color textMutedLight = Color(0xFF94A3B8);

  static const Color textPrimaryDark = Color(0xFFF8FAFC);
  static const Color textSecondaryDark = Color(0xFFCBD5E1);
  static const Color textMutedDark = Color(0xFF64748B);

  // Status & Feedback Colors
  static const Color success = Color(0xFF16A34A);
  static const Color successLight = Color(0xFFDCFCE7);
  static const Color warning = Color(0xFFD97706);
  static const Color warningLight = Color(0xFFFEF3C7);
  static const Color error = Color(0xFFDC2626);
  static const Color errorLight = Color(0xFFFEE2E2);
  static const Color info = Color(0xFF2563EB);
  static const Color infoLight = Color(0xFFDBEAFE);

  // Indian Banknote Palette
  static const Color note10 = Color(0xFFB45309); // Chocolate brown
  static const Color note20 = Color(0xFF65A30D); // Greenish yellow
  static const Color note50 = Color(0xFF0284C7); // Fluorescent blue
  static const Color note100 = Color(0xFF7C3AED); // Lavender / Purple
  static const Color note200 = Color(0xFFEA580C); // Bright orange
  static const Color note500 = Color(0xFF475569); // Stone grey

  // Premium Gradients
  static const LinearGradient primaryGradient = LinearGradient(
    colors: [Color(0xFF167658), Color(0xFF258A90), Color(0xFF596FAF)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient headerGradient = LinearGradient(
    colors: [Color(0xFF166B4F), Color(0xFF247E83), Color(0xFF5369A7)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient buttonGradient = LinearGradient(
    colors: [Color(0xFF91CA4B), Color(0xFF50BE83), Color(0xFF45B7CF)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient coralGradient = LinearGradient(
    colors: [Color(0xFFF1A27E), Color(0xFFE98283), Color(0xFFDA7297)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient violetGradient = LinearGradient(
    colors: [Color(0xFFAA91EA), Color(0xFF7D8CE8), Color(0xFF69A8DF)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient amberGradient = LinearGradient(
    colors: [Color(0xFFF0C76D), Color(0xFFEAA66D), Color(0xFFE48A80)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient cardGlowGradient = LinearGradient(
    colors: [Color(0x1F10B981), Color(0x0510B981)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static Color getNoteColor(String? denomination) {
    switch (denomination) {
      case '10':
        return note10;
      case '20':
        return note20;
      case '50':
        return note50;
      case '100':
        return note100;
      case '200':
        return note200;
      case '500':
        return note500;
      default:
        return primary;
    }
  }
}
