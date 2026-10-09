export type ProfileCompletionField = 'phoneNumber' | 'dateOfBirth';

export type ProfileDetails = {
  phoneNumber?: string | null;
  dateOfBirth?: string | null;
};

export function missingProfileFields(
  user: ProfileDetails | null | undefined,
): ProfileCompletionField[] {
  if (!user) return [];
  return [
    ...(!user.phoneNumber?.trim() ? (['phoneNumber'] as const) : []),
    ...(!user.dateOfBirth?.trim() ? (['dateOfBirth'] as const) : []),
  ];
}
