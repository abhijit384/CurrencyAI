import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter/foundation.dart';

import '../../core/models/user_model.dart';
import '../../core/services/api_client.dart';
import '../../core/services/storage_service.dart';

bool isRejectedSessionError(Object error) {
  if (error is! ApiException) return false;
  return const {
        'AUTH_REQUIRED',
        'INVALID_TOKEN',
        'TOKEN_EXPIRED',
        'SESSION_EXPIRED',
        'UNAUTHORIZED',
      }.contains(error.code) ||
      (error.statusCode == 401 && error.code != 'PROFILE_DETAILS_REQUIRED');
}

class AuthState {
  final bool isLoading;
  final bool isAuthenticated;
  final UserModel? user;
  final String? errorMessage;

  const AuthState({
    this.isLoading = false,
    this.isAuthenticated = false,
    this.user,
    this.errorMessage,
  });

  AuthState copyWith({
    bool? isLoading,
    bool? isAuthenticated,
    UserModel? user,
    String? errorMessage,
  }) {
    return AuthState(
      isLoading: isLoading ?? this.isLoading,
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      user: user ?? this.user,
      errorMessage: errorMessage,
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  AuthNotifier() : super(const AuthState());

  Future<void> restoreSession() async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    String? token;
    try {
      token = await StorageService.instance.getToken();
      if (token == null || token.isEmpty) {
        debugPrint('[CurrencyAI Auth] session-restore outcome=no-token');
        state = state.copyWith(isLoading: false, isAuthenticated: false);
        return;
      }
      final user = await ApiClient.instance.getMe();
      debugPrint('[CurrencyAI Auth] session-restore outcome=restored');
      state = state.copyWith(
        isLoading: false,
        isAuthenticated: true,
        user: user,
      );
    } catch (error) {
      final apiError = error is ApiException ? error : null;
      debugPrint(
        '[CurrencyAI Auth] session-restore outcome=${isRejectedSessionError(error) ? 'rejected' : 'temporarily-unavailable'} tokenPresent=${token?.isNotEmpty == true} status=${apiError?.statusCode ?? 'none'} code=${apiError?.code ?? 'none'}',
      );
      if (token == null || token.isEmpty) {
        state = const AuthState(isAuthenticated: false);
      } else if (isRejectedSessionError(error)) {
        // Clear credentials only when the backend explicitly rejects them.
        // A sleeping service or network timeout must not log a user out.
        await StorageService.instance.clearToken();
        state = const AuthState(isAuthenticated: false);
      } else {
        // Keep the secure token and local scanning available. Cloud-dependent
        // features can report connectivity errors and the next launch retries.
        state = const AuthState(
          isAuthenticated: true,
          errorMessage: 'SESSION_REFRESH_UNAVAILABLE',
        );
      }
    }
  }

  void setUserAfterLogin(UserModel user) {
    state = state.copyWith(
      isAuthenticated: true,
      user: user,
      isLoading: false,
      errorMessage: null,
    );
  }

  Future<void> updateProfile({
    required String name,
    required String phoneNumber,
    required String dateOfBirth,
  }) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final updated = await ApiClient.instance.updateProfile(
        name: name,
        phoneNumber: phoneNumber,
        dateOfBirth: dateOfBirth,
      );
      state = state.copyWith(isLoading: false, user: updated);
    } catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
      rethrow;
    }
  }

  Future<void> logout() async {
    await StorageService.instance.clearToken();
    state = const AuthState(isAuthenticated: false, user: null);
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier();
});
