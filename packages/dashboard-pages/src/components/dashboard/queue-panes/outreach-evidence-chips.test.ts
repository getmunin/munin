import { describe, expect, it } from 'vitest';
import { describeEvidenceChip, describeKbRef } from './outreach-evidence-chips';

describe('describeEvidenceChip', () => {
  it('splits a field=value signal and keeps who it is about', () => {
    expect(describeEvidenceChip({ label: 'Contact Signals', value: 'title=Head chef' })).toEqual({
      group: 'contact',
      field: 'title',
      value: 'Head chef',
      label: 'Contact Signals',
    });
    expect(describeEvidenceChip({ label: 'Company Signals', value: 'industry: Hospitality' })).toMatchObject({
      group: 'company',
      field: 'industry',
      value: 'Hospitality',
    });
  });

  it('leaves a plain value whole', () => {
    expect(describeEvidenceChip({ label: 'Role', value: 'COO' })).toEqual({
      group: null,
      field: null,
      value: 'COO',
      label: 'Role',
    });
    expect(describeEvidenceChip({ label: 'Icp Fit', value: 'field service, 200+ installers' }).field).toBeNull();
  });
});

describe('describeKbRef', () => {
  it('turns a knowledge-base path into a readable article title', () => {
    expect(describeKbRef('kb://help-centre/appliance-warranty')).toBe('Appliance warranty');
    expect(describeKbRef('market-research/field_service_signals.md')).toBe('Field service signals');
  });

  it('has no title for an opaque document id', () => {
    expect(describeKbRef('kdoc_abc')).toBeNull();
    expect(describeKbRef('kb://')).toBeNull();
  });
});
