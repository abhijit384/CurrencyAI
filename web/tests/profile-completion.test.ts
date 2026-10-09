import { describe, expect, it } from 'vitest';
import { missingProfileFields } from '../lib/profileCompletion';

describe('missingProfileFields', () => {
  it('does not require profile details before an account is loaded', () => {
    expect(missingProfileFields(null)).toEqual([]);
  });

  it('requires both mandatory details for an OAuth-created account', () => {
    expect(missingProfileFields({ phoneNumber: null, dateOfBirth: null })).toEqual([
      'phoneNumber',
      'dateOfBirth',
    ]);
  });

  it('requests only the missing detail for an existing account', () => {
    expect(missingProfileFields({ phoneNumber: '+919876543210', dateOfBirth: null })).toEqual([
      'dateOfBirth',
    ]);
  });

  it('does not prompt again after both details are saved', () => {
    expect(missingProfileFields({ phoneNumber: '+919876543210', dateOfBirth: '1990-05-12' })).toEqual(
      [],
    );
  });
});
