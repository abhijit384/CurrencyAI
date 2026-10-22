import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

class StorageService {
  static final StorageService instance = StorageService._();
  StorageService._();

  final FlutterSecureStorage _secure = const FlutterSecureStorage();
  late SharedPreferences _prefs;
  bool _initialized = false;

  static const String _keyToken = 'auth_token';
  static const String _keyUserId = 'auth_user_id';
  static const String _keyOnboardingDone = 'onboarding_done';
  static const String _keyThemeMode = 'theme_mode'; // 'system', 'light', 'dark'
  static const String _keyVoiceGuidance = 'voice_guidance_enabled';
  static const String _keySpeechRate = 'speech_rate';
  static const String _keyHaptics = 'haptics_enabled';
  static const String _keyReducedMotion = 'reduced_motion_enabled';
  static const String _keyAppLanguage = 'app_language';

  Future<void> init() async {
    if (_initialized) return;
    _prefs = await SharedPreferences.getInstance();
    _initialized = true;
  }

  // Auth Token
  Future<void> saveToken(String token) async {
    await _secure.write(key: _keyToken, value: token);
  }

  Future<String?> getToken() async {
    return await _secure.read(key: _keyToken);
  }

  Future<void> clearToken() async {
    await _secure.delete(key: _keyToken);
    await _secure.delete(key: _keyUserId);
  }

  // User ID
  Future<void> saveUserId(String id) async {
    await _secure.write(key: _keyUserId, value: id);
  }

  Future<String?> getUserId() async {
    return await _secure.read(key: _keyUserId);
  }

  // Onboarding
  bool isOnboardingDone() {
    return _prefs.getBool(_keyOnboardingDone) ?? false;
  }

  Future<void> setOnboardingDone(bool done) async {
    await _prefs.setBool(_keyOnboardingDone, done);
  }

  // Settings
  String getThemeMode() {
    return _prefs.getString(_keyThemeMode) ?? 'system';
  }

  Future<void> setThemeMode(String mode) async {
    await _prefs.setString(_keyThemeMode, mode);
  }

  bool isVoiceGuidanceEnabled() {
    return _prefs.getBool(_keyVoiceGuidance) ?? true;
  }

  Future<void> setVoiceGuidanceEnabled(bool enabled) async {
    await _prefs.setBool(_keyVoiceGuidance, enabled);
  }

  double getSpeechRate() {
    return _prefs.getDouble(_keySpeechRate) ?? 0.5;
  }

  Future<void> setSpeechRate(double rate) async {
    await _prefs.setDouble(_keySpeechRate, rate);
  }

  bool isHapticsEnabled() {
    return _prefs.getBool(_keyHaptics) ?? true;
  }

  Future<void> setHapticsEnabled(bool enabled) async {
    await _prefs.setBool(_keyHaptics, enabled);
  }

  bool isReducedMotionEnabled() {
    return _prefs.getBool(_keyReducedMotion) ?? false;
  }

  String getAppLanguage() => _prefs.getString(_keyAppLanguage) ?? 'en';

  Future<void> setAppLanguage(String language) async {
    if (!const {'en', 'hi', 'bn'}.contains(language)) return;
    await _prefs.setString(_keyAppLanguage, language);
  }

  Future<void> setReducedMotionEnabled(bool enabled) async {
    await _prefs.setBool(_keyReducedMotion, enabled);
  }
}
