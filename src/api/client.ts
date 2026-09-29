import Constants from 'expo-constants';
import { tokenStorage } from '@/storage/tokenStorage';

const baseUrl = (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined)?.replace(/\/$/, '') ?? 'http://127.0.0.1:5000';
export class ApiError extends Error { constructor(public readonly code: string, message = 'Request failed') { super(message); } }

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await tokenStorage.get();
  try {
    const response = await fetch(`${baseUrl}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(body.code ?? 'REQUEST_FAILED', body.message ?? 'Request failed');
    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('NETWORK_UNAVAILABLE', 'I could not connect to the CurrencyAI server. Please check the connection and try again.');
  }
}
export { baseUrl };
