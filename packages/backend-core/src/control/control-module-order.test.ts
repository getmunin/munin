import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./control.module.ts', import.meta.url), 'utf8');
const controllersBlock = /controllers:\s*\[([\s\S]*?)\]/.exec(source)?.[1] ?? '';
const order = controllersBlock
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean);

describe('control module controller order', () => {
  it('lists the controllers it checks', () => {
    for (const name of [
      'CmsContentController',
      'CmsDraftsController',
      'CmsTransferController',
      'CmsDeliveryController',
    ]) {
      expect(order).toContain(name);
    }
  });

  it.each(['CmsContentController', 'CmsDraftsController', 'CmsTransferController'])(
    'registers %s before the public delivery routes that would shadow it',
    (name) => {
      expect(order.indexOf(name)).toBeLessThan(order.indexOf('CmsDeliveryController'));
    },
  );
});
