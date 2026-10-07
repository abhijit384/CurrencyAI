import {
  authPolicy,
  normalizeEmail,
  validEmail,
  validPassword,
} from '../../SERVER/src/config/publicAuthPolicy';
import { isValidDateOfBirth, isValidIndianPhone } from '../../SERVER/src/config/profilePolicy';
export { authPolicy, normalizeEmail, validEmail, validPassword };
export { isValidDateOfBirth, isValidIndianPhone, normalizeIndianPhone } from '../../SERVER/src/config/profilePolicy';
export type Field = 'name' | 'email' | 'password' | 'confirm' | 'code' | 'phoneNumber' | 'dateOfBirth';
export type FieldErrors = Partial<Record<Field, string>>;
export function signupErrors(
  name: string,
  email: string,
  password: string,
  confirm: string,
  phoneNumber = '',
  dateOfBirth = '',
): FieldErrors {
  return {
    ...(name.trim().length < authPolicy.nameMin || name.trim().length > authPolicy.nameMax
      ? { name: 'Enter a name between 2 and 80 characters.' }
      : {}),
    ...(!isValidIndianPhone(phoneNumber)
      ? { phoneNumber: 'Enter a valid Indian mobile number beginning with 6, 7, 8, or 9.' }
      : {}),
    ...(!isValidDateOfBirth(dateOfBirth)
      ? { dateOfBirth: 'Enter a valid date of birth that is not in the future.' }
      : {}),
    ...emailErrors(email),
    ...passwordErrors(password, confirm),
  };
}
export const emailErrors = (email: string): FieldErrors =>
  validEmail(email) ? {} : { email: 'Enter a valid email address.' };
export function passwordErrors(password: string, confirm: string): FieldErrors {
  return {
    ...(!validPassword(password) ? { password: 'Use between 8 and 128 characters.' } : {}),
    ...(confirm !== password ? { confirm: 'Passwords do not match.' } : {}),
  };
}
export function loginErrors(email: string, password: string, phoneNumber = '', dateOfBirth = '', requiredProfileFields: readonly ('phoneNumber' | 'dateOfBirth')[] = []): FieldErrors {
  return {
    ...emailErrors(email),
    ...(!password || password.length > authPolicy.passwordMax
      ? { password: 'Enter your account password, up to 128 characters.' }
      : {}),
    ...(requiredProfileFields.includes('phoneNumber') && !isValidIndianPhone(phoneNumber)
      ? { phoneNumber: 'Enter a valid Indian mobile number beginning with 6, 7, 8, or 9.' }
      : {}),
    ...(requiredProfileFields.includes('dateOfBirth') && !isValidDateOfBirth(dateOfBirth)
      ? { dateOfBirth: 'Enter a valid date of birth that is not in the future.' }
      : {}),
  };
}
/** A visual guide, not an entropy estimate or an additional acceptance policy. */
export function passwordStrength(value: string) {
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((pattern) =>
    pattern.test(value),
  ).length;
  const score = !value
    ? 0
    : value.length < 8
      ? 1
      : value.length >= 16 && variety >= 3
        ? 4
        : value.length >= 12 && variety >= 2
          ? 3
          : value.length >= 10 || variety >= 3
            ? 2
            : 1;
  return { score, label: ['Not entered', 'Weak', 'Fair', 'Good', 'Strong'][score]! };
}
/** Synchronous lock: two presses in the same render cannot dispatch two requests. */
export class SubmissionGate {
  private pending = false;
  enter() {
    if (this.pending) return false;
    this.pending = true;
    return true;
  }
  leave() {
    this.pending = false;
  }
}
