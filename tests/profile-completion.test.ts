import { describe, expect, it } from 'vitest';
import { missingProfileFields } from '@/auth/profileCompletion';

describe('missingProfileFields', () => {
  it('requires both mandatory details for a new OAuth account', () => {
    expect(missingProfileFields({ phoneNumber: null, dateOfBirth: null })).toEqual([
      'phoneNumber',
      'dateOfBirth',
    ]);
  });

  it('requests only a missing field for an existing account', () => {
    expect(missingProfileFields({ phoneNumber: '+919876543210', dateOfBirth: null })).toEqual([
      'dateOfBirth',
    ]);
  });

  it('does not prompt again when both details are saved', () => {
    expect(missingProfileFields({ phoneNumber: '+919876543210', dateOfBirth: '1990-05-12' })).toEqual(
      [],
    );
  });
});
