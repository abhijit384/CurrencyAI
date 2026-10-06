import { apiRequest } from './client';

// 8s capability probe + two full 30s security attempts + 350ms backoff, with transport headroom.
// Vendor per-attempt timeouts are unchanged. The backend owns the single transient retry.
export const SECONDARY_REQUEST_TIMEOUT_MS = 75_000;
export function secondaryRequest<T>(
  path: string,
  init: RequestInit,
  timeoutMs = SECONDARY_REQUEST_TIMEOUT_MS,
): Promise<T> {
  return apiRequest<T>(path, init, timeoutMs);
}
