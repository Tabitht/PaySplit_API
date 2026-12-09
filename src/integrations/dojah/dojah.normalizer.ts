import type {
  IDojahIdentityLookupResponse,
  IDojahNormalizedIdentity,
} from './dojah.interface.js';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getStringValue = (
  record: Record<string, unknown>,
  fields: string[],
): string | null => {
  for (const field of fields) {
    const value = record[field];

    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }

  return null;
};

export const normalizeDojahIdentityResponse = (
  response: IDojahIdentityLookupResponse,
): IDojahNormalizedIdentity => {
  const entity = response.entity;

  if (!isRecord(entity)) {
    return {
      identityFound: false,
      firstName: null,
      lastName: null,
      dateOfBirth: null,
      phoneNumber: null,
      photoAvailable: false,
    };
  }

  const firstName = getStringValue(entity, [
    'first_name',
    'firstname',
    'firstName',
  ]);

  const lastName = getStringValue(entity, [
    'last_name',
    'lastname',
    'surname',
    'lastName',
  ]);

  const dateOfBirth = getStringValue(entity, [
    'dob',
    'date_of_birth',
    'dateOfBirth',
  ]);

  const phoneNumber = getStringValue(entity, [
    'phone_number',
    'mobile',
    'phoneNumber',
  ]);

  const photoAvailable = ['image', 'photo', 'image_url', 'photo_url'].some(
    (field) => {
      const value = entity[field];

      return typeof value === 'string' && value.trim().length > 0;
    },
  );

  return {
    identityFound: Object.keys(entity).length > 0,
    firstName,
    lastName,
    dateOfBirth,
    phoneNumber,
    photoAvailable,
  };
};
