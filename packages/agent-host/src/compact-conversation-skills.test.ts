import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { KEPT_MESSAGE_METADATA } from '@getmunin/agent-runtime';
import { TOOLS_BY_URI } from '@getmunin/types';

const MODULES_DIR = fileURLToPath(new URL('../../backend-core/src/modules', import.meta.url));

describe('compact conversations given to background jobs', () => {
  const readers = [...TOOLS_BY_URI].filter(([, tools]) => tools.includes('conv_get_conversation'));

  it.each(readers.map(([uri]) => uri))('keep every message metadata key %s reads', (uri) => {
    const [module, slug] = uri.replace('skill://', '').split('/');
    const skill = readFileSync(`${MODULES_DIR}/${module}/skills/${slug}.md`, 'utf8');
    const keys = [...skill.matchAll(/metadata\.([A-Za-z]+)/g)].map((m) => m[1]!);
    expect(keys.filter((key) => !KEPT_MESSAGE_METADATA.has(key))).toEqual([]);
  });
});
