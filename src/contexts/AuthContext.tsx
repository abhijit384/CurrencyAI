import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { apiRequest } from '@/api/client';
import { tokenStorage } from '@/storage/tokenStorage';
import { normalizeEmail } from '@/auth/validation';
import { ResetCredential } from '@/auth/ResetCredential';

interface User {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string | null;
  dateOfBirth: string | null;
}
export interface OtpChallenge {
  challengeId: string;
  emailHint: string;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
}
export type OtpPurpose = 'signup' | 'login';
interface AuthValue {
  user: User | null;
  loading: boolean;
  login: (
    email: string,
    password: string,
    phoneNumber?: string,
    dateOfBirth?: string,
    signal?: AbortSignal,
  ) => Promise<OtpChallenge>;
  signup: (
    name: string,
    email: string,
    password: string,
    phoneNumber: string,
    dateOfBirth: string,
    signal?: AbortSignal,
  ) => Promise<OtpChallenge>;
  updateProfile: (
    name: string,
    phoneNumber: string,
    dateOfBirth: string,
    signal?: AbortSignal,
  ) => Promise<void>;
  verifyOtp: (
    purpose: OtpPurpose,
    challengeId: string,
    code: string,
    signal?: AbortSignal,
  ) => Promise<void>;
  resendOtp: (challengeId: string, signal?: AbortSignal) => Promise<OtpChallenge>;
  requestPasswordReset: (email: string, signal?: AbortSignal) => Promise<OtpChallenge>;
  verifyPasswordReset: (challengeId: string, code: string, signal?: AbortSignal) => Promise<void>;
  resetPassword: (password: string, confirmPassword: string, signal?: AbortSignal) => Promise<void>;
  clearPasswordReset: () => void;
  hasPasswordReset: () => boolean;
  passwordResetComplete: boolean;
  completeOAuth: (code: string, signal?: AbortSignal) => Promise<boolean>;
  acknowledgePasswordReset: () => void;
  logout: () => Promise<void>;
}
const AuthContext = createContext<AuthValue | null>(null);
const post = <T,>(path: string, body: object, signal?: AbortSignal) =>
  apiRequest<T>(path, { method: 'POST', body: JSON.stringify(body), signal });
const checkActive = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new Error('AUTH_CANCELLED');
};

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordResetComplete, setPasswordResetComplete] = useState(false);
  const reset = useRef(new ResetCredential());
  useEffect(() => {
    let active = true;
    const credential = reset.current;
    tokenStorage
      .get()
      .then(async (token) => {
        if (token) {
          try {
            const result = await apiRequest<{ user: User }>('/auth/me');
            if (active) setUser(result.user);
          } catch {
            await tokenStorage.clear();
          }
        }
      })
      .catch(() => {
        /* Secure storage may be unavailable; keep the user signed out. */
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      credential.clear();
    };
  }, []);
  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      login: (email, password, phoneNumber, dateOfBirth, signal) =>
        post('/auth/login', { email: normalizeEmail(email), password, phoneNumber, dateOfBirth }, signal),
      signup: (name, email, password, phoneNumber, dateOfBirth, signal) =>
        post('/auth/signup', { name: name.trim(), email: normalizeEmail(email), password, phoneNumber, dateOfBirth }, signal),
      updateProfile: async (name, phoneNumber, dateOfBirth, signal) => {
        const result = await post<{ user: User }>('/auth/profile', { name: name.trim(), phoneNumber, dateOfBirth }, signal);
        checkActive(signal);
        setUser(result.user);
      },
      verifyOtp: async (purpose, challengeId, code, signal) => {
        const path = purpose === 'signup' ? '/auth/signup/verify-otp' : '/auth/login/verify-otp';
        const result = await post<{ token: string; user: User }>(
          path,
          { challengeId, code },
          signal,
        );
        checkActive(signal);
        await tokenStorage.set(result.token);
        if (signal?.aborted) {
          await tokenStorage.clear();
          return;
        }
        setUser(result.user);
      },
      resendOtp: (challengeId, signal) => post('/auth/otp/resend', { challengeId }, signal),
      requestPasswordReset: (email, signal) => {
        reset.current.clear();
        setPasswordResetComplete(false);
        return post('/auth/password/forgot', { email: normalizeEmail(email) }, signal);
      },
      verifyPasswordReset: async (challengeId, code, signal) => {
        reset.current.clear();
        const result = await post<{ resetToken: string; expiresInSeconds: number }>(
          '/auth/password/verify-otp',
          { challengeId, code },
          signal,
        );
        checkActive(signal);
        reset.current.set(result.resetToken, result.expiresInSeconds);
      },
      resetPassword: async (password, confirmPassword, signal) => {
        const resetToken = reset.current.get();
        await post('/auth/password/reset', { resetToken, password, confirmPassword }, signal);
        reset.current.clear();
        // Password reset never signs in; previously persisted sessions are revoked server-side.
        await tokenStorage.clear();
        setUser(null);
        setPasswordResetComplete(true);
      },
      clearPasswordReset: () => reset.current.clear(),
      hasPasswordReset: () => reset.current.valid(),
      passwordResetComplete,
      completeOAuth: async (code, signal) => {
        const result = await post<{ token: string; user: User; firstLogin: boolean }>(
          '/auth/oauth/exchange', { code, client: 'mobile' }, signal,
        );
        checkActive(signal);
        await tokenStorage.set(result.token);
        if (signal?.aborted) { await tokenStorage.clear(); return false; }
        setUser(result.user);
        return result.firstLogin;
      },
      acknowledgePasswordReset: () => setPasswordResetComplete(false),
      logout: async () => {
        reset.current.clear();
        setPasswordResetComplete(false);
        await tokenStorage.clear();
        setUser(null);
      },
    }),
    [user, loading, passwordResetComplete],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is missing');
  return value;
}
