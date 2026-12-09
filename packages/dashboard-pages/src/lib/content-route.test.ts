import { describe, expect, it } from 'vitest';
import {
  contentPath,
  mergeSearch,
  parseContentRoute,
  sourceHost,
  stripLeadingHeading,
} from './content-route';

describe('parseContentRoute', () => {
  it('opens the knowledge base when no view is in the path', () => {
    expect(parseContentRoute('/dashboard/content')).toEqual({ view: 'kb', id: null });
    expect(parseContentRoute('/dashboard/content/')).toEqual({ view: 'kb', id: null });
  });

  it('reads the view and the selected id', () => {
    expect(parseContentRoute('/dashboard/content/cms')).toEqual({ view: 'cms', id: null });
    expect(parseContentRoute('/dashboard/content/media/ast_1')).toEqual({ view: 'media', id: 'ast_1' });
  });

  it('falls back to the knowledge base for an unknown view', () => {
    expect(parseContentRoute('/dashboard/content/files/x')).toEqual({ view: 'kb', id: null });
  });

  it('round-trips through contentPath', () => {
    expect(parseContentRoute(contentPath('kb', 'kbd_9'))).toEqual({ view: 'kb', id: 'kbd_9' });
    expect(contentPath('cms')).toBe('/dashboard/content/cms');
  });
});

describe('mergeSearch', () => {
  it('sets, replaces and drops parameters', () => {
    expect(mergeSearch('?space=a&q=x', { space: 'b', q: null })).toBe('?space=b');
    expect(mergeSearch('', { status: 'draft' })).toBe('?status=draft');
    expect(mergeSearch('?status=draft', { status: '' })).toBe('');
  });
});

describe('stripLeadingHeading', () => {
  it('drops a first heading that repeats the title', () => {
    expect(stripLeadingHeading('# Opening hours\n\nWe open at nine.', 'Opening hours')).toBe(
      'We open at nine.',
    );
  });

  it('keeps a first heading that says something else', () => {
    const body = '# Summary\n\nText';
    expect(stripLeadingHeading(body, 'Opening hours')).toBe(body);
  });

  it('leaves a body without a leading heading alone', () => {
    expect(stripLeadingHeading('Plain text', 'Plain text')).toBe('Plain text');
  });
});

describe('sourceHost', () => {
  it('shows the host without www', () => {
    expect(sourceHost('https://www.example.com/help/returns')).toBe('example.com');
  });

  it('returns null for missing or broken urls', () => {
    expect(sourceHost(null)).toBeNull();
    expect(sourceHost('not a url')).toBeNull();
  });
});
