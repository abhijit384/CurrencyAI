import 'user_model.dart';

class OtpChallengeResponse {
  final String challengeId;
  final String emailHint;
  final int expiresInSeconds;
  final int resendAvailableInSeconds;
  final bool firstLogin;

  OtpChallengeResponse({
    required this.challengeId,
    required this.emailHint,
    required this.expiresInSeconds,
    required this.resendAvailableInSeconds,
    this.firstLogin = false,
  });

  factory OtpChallengeResponse.fromJson(Map<String, dynamic> json) {
    return OtpChallengeResponse(
      challengeId: json['challengeId'] as String? ?? '',
      emailHint: json['emailHint'] as String? ?? '',
      expiresInSeconds: (json['expiresInSeconds'] as num?)?.toInt() ?? 300,
      resendAvailableInSeconds:
          (json['resendAvailableInSeconds'] as num?)?.toInt() ?? 60,
      firstLogin: json['firstLogin'] == true,
    );
  }
}

class AuthSuccessResponse {
  final UserModel user;
  final String token;

  AuthSuccessResponse({required this.user, required this.token});

  factory AuthSuccessResponse.fromJson(Map<String, dynamic> json) {
    return AuthSuccessResponse(
      user: UserModel.fromJson(json['user'] as Map<String, dynamic>? ?? {}),
      token: json['token'] as String? ?? '',
    );
  }
}
