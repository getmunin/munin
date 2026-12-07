import { describe, expect, it } from 'vitest';
import { capitalize, classifyEdgeLabel, fieldName, parseIsoDuration } from './journey-labels';

describe('parseIsoDuration', () => {
  it('splits every unit the journey schema allows', () => {
    expect(parseIsoDuration('P7D')).toEqual({ weeks: 0, days: 7, hours: 0, minutes: 0 });
    expect(parseIsoDuration('P1W2DT3H30M')).toEqual({ weeks: 1, days: 2, hours: 3, minutes: 30 });
    expect(parseIsoDuration('PT2H')).toEqual({ weeks: 0, days: 0, hours: 2, minutes: 0 });
  });

  it('rejects strings the schema would reject', () => {
    expect(parseIsoDuration('P')).toBeNull();
    expect(parseIsoDuration('P1DT')).toBeNull();
    expect(parseIsoDuration('7 days')).toBeNull();
    expect(parseIsoDuration('P1M')).toBeNull();
  });
});

describe('classifyEdgeLabel', () => {
  it('hides the plain sequence edges and names the rest', () => {
    expect(classifyEdgeLabel('next')).toEqual({ kind: 'hidden' });
    expect(classifyEdgeLabel('jump')).toEqual({ kind: 'hidden' });
    expect(classifyEdgeLabel('on_reply')).toEqual({ kind: 'known', key: 'on_reply' });
    expect(classifyEdgeLabel('rule_2')).toEqual({ kind: 'rule', n: 2 });
    expect(classifyEdgeLabel('outcome_booked_meeting')).toEqual({ kind: 'name', text: 'booked meeting' });
    expect(classifyEdgeLabel('variant_b')).toEqual({ kind: 'name', text: 'variant b' });
  });
});

describe('fieldName and capitalize', () => {
  it('turns a contact field path into words', () => {
    expect(fieldName('contact.renewalDate')).toBe('renewal date');
    expect(fieldName('context.trial_ends_at')).toBe('trial ends at');
    expect(capitalize('nådde slutten')).toBe('Nådde slutten');
  });
});
