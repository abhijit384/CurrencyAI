/// API Constants matching the production Render backend (https://currencyai-5lac.onrender.com)
class ApiConstants {
  static const String baseUrl = 'https://currencyai-5lac.onrender.com';
  static const Duration timeout = Duration(
    seconds: 45,
  ); // Support Render cold starts

  // Health
  static const String health = '/health';

  // Authentication
  static const String signup = '/auth/signup';
  static const String verifySignupOtp = '/auth/signup/verify-otp';
  static const String login = '/auth/login';
  static const String verifyLoginOtp = '/auth/login/verify-otp';
  static const String resendOtp = '/auth/otp/resend';
  static const String forgotPassword = '/auth/password/forgot';
  static const String verifyPasswordOtp = '/auth/password/verify-otp';
  static const String resetPassword = '/auth/password/reset';
  static const String oauthExchange = '/auth/oauth/exchange';
  static const String me = '/auth/me';
  static const String updateProfile = '/auth/profile';
  static const String deleteAccountRequest = '/auth/account/delete/request';
  static const String deleteAccountConfirm = '/auth/account/delete/confirm';

  // Scan History
  static const String history = '/history';

  // Analysis & Security
  static const String analyzeDenomination = '/analysis/denomination';
  static const String analyzeSecurity = '/analysis/security';
  static const String completeGeminiUsage = '/analysis/gemini-usage/complete';

  // Customer care
  static const String supportChat = '/support/assistant/chat';
  static const String supportTickets = '/support/tickets';
}
