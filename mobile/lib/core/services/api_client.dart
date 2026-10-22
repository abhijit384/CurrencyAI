import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../constants/api_constants.dart';
import '../models/auth_response.dart';
import '../models/history_model.dart';
import '../models/user_model.dart';
import 'storage_service.dart';

class ApiException implements Exception {
  final String message;
  final String? code;
  final int? statusCode;
  final dynamic details;

  ApiException(this.message, {this.code, this.statusCode, this.details});

  @override
  String toString() => message;
}

class ApiClient {
  static final ApiClient instance = ApiClient._();
  late final Dio _dio;

  ApiClient._() {
    _dio = Dio(
      BaseOptions(
        baseUrl: ApiConstants.baseUrl,
        connectTimeout: ApiConstants.timeout,
        receiveTimeout: ApiConstants.timeout,
        sendTimeout: ApiConstants.timeout,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = options.extra['skipAuth'] == true
              ? null
              : await StorageService.instance.getToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          return handler.next(options);
        },
        onError: (DioException error, handler) {
          // Keep logs metadata-only; response bodies can include user content.
          debugPrint(
            '[ApiClient] Request failed: ${error.requestOptions.path} -> ${error.response?.statusCode ?? error.type.name}',
          );
          return handler.next(error);
        },
      ),
    );
  }

  ApiException _handleError(dynamic error) {
    if (error is DioException) {
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout ||
          error.type == DioExceptionType.sendTimeout) {
        return ApiException(
          'Server response timed out. The server may be waking up from sleep. Please try again.',
          code: 'TIMEOUT',
        );
      }
      if (error.type == DioExceptionType.connectionError) {
        return ApiException(
          'Unable to connect to the CurrencyAI cloud service. Please check your internet connection.',
          code: 'CONNECTION_ERROR',
        );
      }
      final data = error.response?.data;
      if (data is Map<String, dynamic>) {
        final code = data['code'] as String?;
        final message =
            data['message'] as String? ?? _mapErrorCodeToMessage(code);
        return ApiException(
          message,
          code: code,
          statusCode: error.response?.statusCode,
          details: data['details'],
        );
      }
      return ApiException(
        'Request failed with status ${error.response?.statusCode ?? 'error'}',
        statusCode: error.response?.statusCode,
      );
    }
    return ApiException(error.toString());
  }

  String _mapErrorCodeToMessage(String? code) {
    switch (code) {
      case 'EMAIL_IN_USE':
        return 'An account already exists with this email address.';
      case 'PHONE_IN_USE':
        return 'This mobile number is already linked to another account.';
      case 'INVALID_CREDENTIALS':
        return 'Email or password is incorrect.';
      case 'OTP_INVALID':
        return 'The verification code entered is incorrect or expired.';
      case 'OTP_EXPIRED':
        return 'The verification code has expired. Please request a new code.';
      case 'OTP_ATTEMPTS_EXCEEDED':
        return 'Too many invalid attempts. Please request a new code.';
      case 'OTP_RESEND_COOLDOWN':
        return 'Please wait a moment before requesting another code.';
      case 'PROFILE_DETAILS_REQUIRED':
        return 'Please provide your Indian mobile number and date of birth.';
      default:
        return 'An unexpected error occurred. Please try again.';
    }
  }

  /// Bounded GET-only service wake-up. Never retries an analysis or auth POST.
  Future<void> warmBackend() async {
    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        final response = await _dio.get(
          ApiConstants.health,
          options: Options(
            connectTimeout: const Duration(seconds: 4),
            receiveTimeout: const Duration(seconds: 5),
            sendTimeout: const Duration(seconds: 4),
          ),
        );
        if (response.statusCode == 200) return;
      } catch (_) {
        if (attempt == 0)
          await Future<void>.delayed(const Duration(seconds: 1));
      }
    }
  }

  // Health check
  Future<bool> checkHealth() async {
    try {
      final res = await _dio.get(ApiConstants.health);
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  // Sign up
  Future<OtpChallengeResponse> signup({
    required String name,
    required String email,
    required String password,
    required String phoneNumber,
    required String dateOfBirth,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.signup,
        data: {
          'name': name.trim(),
          'email': email.trim().toLowerCase(),
          'password': password,
          'phoneNumber': phoneNumber.trim(),
          'dateOfBirth': dateOfBirth.trim(),
        },
      );
      return OtpChallengeResponse.fromJson(res.data as Map<String, dynamic>);
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Verify Signup OTP
  Future<AuthSuccessResponse> verifySignupOtp({
    required String challengeId,
    required String code,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.verifySignupOtp,
        data: {'challengeId': challengeId, 'code': code.trim()},
      );
      final response = AuthSuccessResponse.fromJson(
        res.data as Map<String, dynamic>,
      );
      await StorageService.instance.saveToken(response.token);
      await StorageService.instance.saveUserId(response.user.id);
      return response;
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Login
  Future<OtpChallengeResponse> login({
    required String email,
    required String password,
    String? phoneNumber,
    String? dateOfBirth,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.login,
        data: {
          'email': email.trim().toLowerCase(),
          'password': password,
          if (phoneNumber != null) 'phoneNumber': phoneNumber.trim(),
          if (dateOfBirth != null) 'dateOfBirth': dateOfBirth.trim(),
        },
      );
      return OtpChallengeResponse.fromJson(res.data as Map<String, dynamic>);
    } catch (e) {
      throw _handleError(e);
    }
  }

  Future<OtpChallengeResponse> exchangeOAuthCode(String code) async {
    if (code.isEmpty || code.length > 256) {
      throw ApiException(
        'The secure sign-in response was invalid.',
        code: 'OAUTH_EXCHANGE_INVALID',
      );
    }
    try {
      final response = await _dio.post(
        ApiConstants.oauthExchange,
        data: {'code': code, 'client': 'mobile'},
        options: Options(
          extra: const {'skipAuth': true},
          connectTimeout: const Duration(seconds: 5),
          receiveTimeout: const Duration(seconds: 12),
          sendTimeout: const Duration(seconds: 12),
        ),
      );
      return OtpChallengeResponse.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    } catch (error) {
      throw _handleError(error);
    }
  }

  // Verify Login OTP
  Future<AuthSuccessResponse> verifyLoginOtp({
    required String challengeId,
    required String code,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.verifyLoginOtp,
        data: {'challengeId': challengeId, 'code': code.trim()},
      );
      final response = AuthSuccessResponse.fromJson(
        res.data as Map<String, dynamic>,
      );
      await StorageService.instance.saveToken(response.token);
      await StorageService.instance.saveUserId(response.user.id);
      return response;
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Resend OTP
  Future<OtpChallengeResponse> resendOtp(String challengeId) async {
    try {
      final res = await _dio.post(
        ApiConstants.resendOtp,
        data: {'challengeId': challengeId},
      );
      return OtpChallengeResponse.fromJson(res.data as Map<String, dynamic>);
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Forgot Password
  Future<OtpChallengeResponse> forgotPassword(String email) async {
    try {
      final res = await _dio.post(
        ApiConstants.forgotPassword,
        data: {'email': email.trim().toLowerCase()},
      );
      return OtpChallengeResponse.fromJson(res.data as Map<String, dynamic>);
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Verify Password OTP -> returns resetToken
  Future<String> verifyPasswordOtp({
    required String challengeId,
    required String code,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.verifyPasswordOtp,
        data: {'challengeId': challengeId, 'code': code.trim()},
      );
      return (res.data as Map<String, dynamic>)['resetToken'] as String;
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Reset Password
  Future<bool> resetPassword({
    required String resetToken,
    required String newPassword,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.resetPassword,
        data: {
          'resetToken': resetToken,
          'password': newPassword,
          'confirmPassword': newPassword,
        },
      );
      return res.statusCode == 200;
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Current User (/auth/me)
  Future<UserModel> getMe() async {
    try {
      // Startup session restoration must not hold the splash screen for the
      // general 45-second scan timeout while Render wakes from sleep.
      final res = await _dio.get(
        ApiConstants.me,
        options: Options(
          connectTimeout: const Duration(seconds: 8),
          receiveTimeout: const Duration(seconds: 12),
          sendTimeout: const Duration(seconds: 8),
        ),
      );
      final userJson =
          (res.data as Map<String, dynamic>)['user'] as Map<String, dynamic>;
      return UserModel.fromJson(userJson);
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Update Profile
  Future<UserModel> updateProfile({
    required String name,
    required String phoneNumber,
    required String dateOfBirth,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.updateProfile,
        data: {
          'name': name.trim(),
          'phoneNumber': phoneNumber.trim(),
          'dateOfBirth': dateOfBirth.trim(),
        },
      );
      final userJson =
          (res.data as Map<String, dynamic>)['user'] as Map<String, dynamic>;
      return UserModel.fromJson(userJson);
    } catch (e) {
      throw _handleError(e);
    }
  }

  // History List
  Future<List<HistoryItem>> getHistory() async {
    try {
      final res = await _dio.get(ApiConstants.history);
      final list =
          (res.data as Map<String, dynamic>)['history'] as List<dynamic>? ?? [];
      return list
          .map((item) => HistoryItem.fromJson(item as Map<String, dynamic>))
          .toList();
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Save Scan to History
  Future<String> saveHistory(HistoryItem item) async {
    try {
      final res = await _dio.post(ApiConstants.history, data: item.toJson());
      final id = (res.data as Map<String, dynamic>)['id'];
      if (id is! String || id.isEmpty) {
        throw ApiException('The server did not confirm the saved scan record.');
      }
      return id;
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Delete History Item
  Future<bool> deleteHistoryItem(String id) async {
    try {
      final res = await _dio.delete('${ApiConstants.history}/$id');
      return res.statusCode == 200;
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Clear All History
  Future<bool> clearHistory() async {
    try {
      final res = await _dio.delete(ApiConstants.history);
      return res.statusCode == 200;
    } catch (e) {
      throw _handleError(e);
    }
  }

  Future<OtpChallengeResponse> requestAccountDeletion() async {
    try {
      final res = await _dio.post(ApiConstants.deleteAccountRequest);
      return OtpChallengeResponse.fromJson(res.data as Map<String, dynamic>);
    } catch (e) {
      throw _handleError(e);
    }
  }

  Future<void> confirmAccountDeletion({
    required String challengeId,
    required String code,
  }) async {
    try {
      await _dio.post(
        ApiConstants.deleteAccountConfirm,
        data: {'challengeId': challengeId, 'code': code.trim()},
      );
    } catch (e) {
      throw _handleError(e);
    }
  }

  Future<Map<String, dynamic>> askCustomerCare({
    required List<Map<String, String>> messages,
    required String language,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.supportChat,
        data: {'messages': messages, 'language': language},
      );
      return Map<String, dynamic>.from(res.data as Map);
    } catch (e) {
      throw _handleError(e);
    }
  }

  Future<Map<String, dynamic>> createSupportTicket({
    required String name,
    required String email,
    required String category,
    required String message,
  }) async {
    try {
      final res = await _dio.post(
        ApiConstants.supportTickets,
        data: {
          'name': name.trim(),
          'email': email.trim().toLowerCase(),
          'category': category,
          'message': message.trim(),
        },
      );
      return Map<String, dynamic>.from(res.data as Map);
    } catch (e) {
      throw _handleError(e);
    }
  }

  // Online Gemini Visual Security Analysis
  Future<Map<String, dynamic>?> checkVisualSecurity({
    required String denomination,
    required double confidence,
    required String imageBase64,
    required int width,
    required int height,
    List<double>? scores,
    required Map<String, dynamic> ocrEvidence,
    int? imageWidth,
    int? imageHeight,
    required Map<String, dynamic> quality,
    required String scanId,
    String decisionSource = 'TFLITE_HIGH_CONFIDENCE',
  }) async {
    try {
      final payload = {
        'denomination': denomination,
        'confidence': confidence,
        'decisionSource': decisionSource,
        if (scores != null && scores.length == 8) 'scores': scores,
        'front': {
          'imageBase64': imageBase64,
          'width': (imageWidth ?? width).clamp(224, 12000),
          'height': (imageHeight ?? height).clamp(224, 12000),
          'mimeType': 'image/jpeg',
        },
        'quality': quality,
        'ocr': ocrEvidence,
      };

      final res = await _dio.post(
        ApiConstants.analyzeSecurity,
        data: payload,
        options: Options(headers: {'X-Scan-Id': scanId}),
      );
      if (kDebugMode) {
        final body = res.data;
        final evidence = body is Map ? body['evidence'] : null;
        final timing = body is Map ? body['securityTiming'] : null;
        debugPrint(
          '[CurrencyAI Security Client] response '
          'scanId=$scanId status=${res.statusCode} '
          'requestId=${res.headers.value('x-request-id') ?? 'unavailable'} '
          'assessment=${evidence is Map ? evidence['securityAssessment'] ?? evidence['assessment'] : 'unavailable'} '
          'latencyMs=${timing is Map ? timing['totalMs'] ?? timing['requestMs'] : 'unavailable'}',
        );
      }
      return res.data as Map<String, dynamic>?;
    } catch (e) {
      if (kDebugMode) {
        final dio = e is DioException ? e : null;
        final data = dio?.response?.data;
        final rawCode = data is Map ? data['code'] ?? data['reasonCode'] : null;
        final safeCode =
            rawCode is String && RegExp(r'^[A-Z0-9_]{1,64}$').hasMatch(rawCode)
            ? rawCode
            : 'UNCLASSIFIED';
        final failureType = dio == null
            ? 'UNEXPECTED_ERROR'
            : dio.type == DioExceptionType.connectionTimeout ||
                  dio.type == DioExceptionType.receiveTimeout ||
                  dio.type == DioExceptionType.sendTimeout
            ? 'TIMEOUT'
            : dio.type == DioExceptionType.connectionError
            ? 'NETWORK_ERROR'
            : dio.response != null
            ? 'HTTP_ERROR'
            : dio.type.name.toUpperCase();
        debugPrint(
          '[CurrencyAI Security Client] unavailable '
          'scanId=$scanId status=${dio?.response?.statusCode ?? 'none'} '
          'category=$failureType code=$safeCode '
          'requestId=${dio?.response?.headers.value('x-request-id') ?? 'unavailable'}',
        );
      }
      return null;
    }
  }

  Future<void> completeGeminiUsage(String scanId) async {
    try {
      await _dio.post(
        ApiConstants.completeGeminiUsage,
        options: Options(
          headers: {'X-Scan-Id': scanId},
          connectTimeout: const Duration(seconds: 3),
          sendTimeout: const Duration(seconds: 3),
          receiveTimeout: const Duration(seconds: 3),
        ),
      );
    } catch (_) {
      // Usage telemetry is best-effort and never changes the scan decision.
    }
  }
}
