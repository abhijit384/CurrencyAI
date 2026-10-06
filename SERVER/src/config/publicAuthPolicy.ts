/** Public validation rules shared by the app and API. Contains no server configuration. */
export const authPolicy = { passwordMin: 8, passwordMax: 128, nameMin: 2, nameMax: 80 } as const;
// Matches the existing Zod email syntax; normalization happens before validation.
export const emailPattern =
  /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const validEmail = (value: string) => emailPattern.test(normalizeEmail(value));
export const validPassword = (value: string) =>
  value.length >= authPolicy.passwordMin && value.length <= authPolicy.passwordMax;
