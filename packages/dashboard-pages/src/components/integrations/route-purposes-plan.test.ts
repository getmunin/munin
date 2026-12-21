import { describe, expect, it } from 'vitest';
import { duplicatePurpose, initialPurposeChannels, routingChanges } from './route-purposes-plan';

const routes = [
  { id: 'r-default', purpose: 'default', channelId: 'C1' },
  { id: 'r-esc', purpose: 'escalations', channelId: 'C2' },
  { id: 'r-widget', purpose: 'default', channelId: 'C9', convChannelId: 'ch_widget' },
];

describe('initialPurposeChannels', () => {
  it('ignores source-channel overrides when reading a purpose', () => {
    expect(initialPurposeChannels(routes, ['default', 'escalations', 'approvals'])).toEqual({
      default: 'C1',
      escalations: 'C2',
      approvals: '',
    });
  });
});

describe('routingChanges', () => {
  it('sends nothing when no purpose changed', () => {
    expect(routingChanges(routes, { default: 'C1', escalations: 'C2', approvals: '' })).toEqual([]);
  });

  it('removes a route whose purpose was cleared, before setting the others', () => {
    expect(routingChanges(routes, { default: 'C2', escalations: '' })).toEqual([
      { kind: 'remove', purpose: 'escalations', routeId: 'r-esc' },
      { kind: 'set', purpose: 'default', channelId: 'C2' },
    ]);
  });

  it('sets a purpose that had no route', () => {
    expect(routingChanges(routes, { approvals: 'C3' })).toEqual([
      { kind: 'set', purpose: 'approvals', channelId: 'C3' },
    ]);
  });

  it('never removes a source-channel override', () => {
    expect(routingChanges([routes[2]!], { default: '' })).toEqual([]);
  });
});

describe('duplicatePurpose', () => {
  it('names the later purpose that reuses a channel', () => {
    expect(
      duplicatePurpose({ default: 'C1', escalations: 'C1' }, ['default', 'escalations']),
    ).toBe('escalations');
  });

  it('allows several purposes to be unset', () => {
    expect(
      duplicatePurpose({ default: 'C1', escalations: '', approvals: '' }, ['default', 'escalations', 'approvals']),
    ).toBeNull();
  });
});
