import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import nb from '../../messages/nb.json';
import { QUEUE_KIND_ICONS } from './queue-kind-icon';

describe('queue kind icons', () => {
  it('gives every queue kind an icon and a spoken label in both locales', () => {
    const kinds = Object.keys(QUEUE_KIND_ICONS);
    expect(kinds.sort()).toEqual(['broadcast', 'cms', 'crm', 'feedback', 'kb', 'outreach', 'social']);
    for (const messages of [en, nb]) {
      const labels: Record<string, unknown> = messages.dashboard.console.review.kindLabel;
      expect(kinds.filter((kind) => typeof labels[kind] !== 'string')).toEqual([]);
    }
  });
});
