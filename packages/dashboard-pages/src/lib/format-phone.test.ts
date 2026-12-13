import { describe, expect, it } from 'vitest';
import { formatPhoneNumber } from './format-phone';

describe('formatPhoneNumber', () => {
  it('groups an E.164 number in international form', () => {
    expect(formatPhoneNumber('+4799999999')).toBe('+47 999 99 999');
    expect(formatPhoneNumber('+14155550123')).toBe('+1 415 555 0123');
  });

  it('reads a number without a country code as Norwegian', () => {
    expect(formatPhoneNumber('99999999')).toBe('+47 999 99 999');
    expect(formatPhoneNumber('999 99 999')).toBe('+47 999 99 999');
  });

  it('honours an explicit default country', () => {
    expect(formatPhoneNumber('4155550123', 'US')).toBe('+1 415 555 0123');
  });

  it('leaves anything that is not a phone number untouched', () => {
    expect(formatPhoneNumber('Acme')).toBe('Acme');
    expect(formatPhoneNumber('ola99999999@example.com')).toBe('ola99999999@example.com');
    expect(formatPhoneNumber('12345')).toBe('12345');
  });
});
