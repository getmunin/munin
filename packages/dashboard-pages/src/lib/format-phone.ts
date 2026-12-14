import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

const PHONE_SHAPE = /^\+?[\d\s().-]+$/;

export function formatPhoneNumber(raw: string, defaultCountry: CountryCode = 'NO'): string {
  const value = raw.trim();
  if (!PHONE_SHAPE.test(value)) return raw;
  const parsed = parsePhoneNumberFromString(value, defaultCountry);
  return parsed?.isValid() ? parsed.formatInternational() : raw;
}
