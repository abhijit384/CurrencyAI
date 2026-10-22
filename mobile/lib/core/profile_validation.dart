/// Shared client-side validation for profile data. The backend remains authoritative.
class ProfileValidation {
  ProfileValidation._();

  /// Accepts common Indian phone formatting and returns +91 followed by 10 digits.
  static String? normalizeIndianPhone(String input) {
    final compact = input.trim().replaceAll(RegExp(r'[\s().-]'), '');
    final digits = compact.startsWith('+') ? compact.substring(1) : compact;
    final national = digits.startsWith('91') && digits.length == 12
        ? digits.substring(2)
        : digits;
    if (!RegExp(r'^[6-9]\d{9}$').hasMatch(national)) return null;
    return '+91$national';
  }

  /// Strict YYYY-MM-DD calendar date that is not in the future.
  static bool isValidDateOfBirth(String input, {DateTime? today}) {
    final value = input.trim();
    if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) return false;
    final parts = value.split('-').map(int.parse).toList(growable: false);
    final date = DateTime(parts[0], parts[1], parts[2]);
    if (date.year != parts[0] ||
        date.month != parts[1] ||
        date.day != parts[2]) {
      return false;
    }
    final current = today ?? DateTime.now();
    final calendarToday = DateTime(current.year, current.month, current.day);
    return !date.isAfter(calendarToday);
  }
}
