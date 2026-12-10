import { describe, expect, it } from 'vitest';
import { classifySpace, HIDDEN_SPACE_SLUGS, isAgentConfigDoc } from './kb-spaces';

describe('classifySpace', () => {
  it('puts the runtime prompts under agent setup and the website import under imported', () => {
    expect(classifySpace('agent-runtime')).toBe('agent');
    expect(classifySpace('website-import')).toBe('imported');
    expect(classifySpace('help-center')).toBe('knowledge');
  });
});

describe('HIDDEN_SPACE_SLUGS', () => {
  it('hides the runtime prompts and the curation inbox from space pickers', () => {
    expect([...HIDDEN_SPACE_SLUGS].sort()).toEqual(['agent-runtime', 'kb-curation-inbox']);
  });
});

describe('isAgentConfigDoc', () => {
  it('flags seeded system prompts wherever they live', () => {
    expect(isAgentConfigDoc('help-center', 'anything', true)).toBe(true);
  });

  it('flags every document in the runtime space', () => {
    expect(isAgentConfigDoc('agent-runtime', 'channel-cch-1', false)).toBe(true);
  });

  it('flags only the company profile among imported website pages', () => {
    expect(isAgentConfigDoc('website-import', 'company-profile', false)).toBe(true);
    expect(isAgentConfigDoc('website-import', 'about-us', false)).toBe(false);
  });

  it('leaves ordinary knowledge alone', () => {
    expect(isAgentConfigDoc('help-center', null, false)).toBe(false);
  });
});
