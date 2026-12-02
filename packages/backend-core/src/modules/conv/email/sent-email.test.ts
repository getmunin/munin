import { describe, expect, it } from 'vitest';
import { BUILT_IN_EMAIL_TEMPLATE, renderEmail } from '../../outreach/email-template-render.ts';
import {
  DISABLED_UNSUBSCRIBE_ATTRIBUTE,
  disableUnsubscribeLinks,
  renderedEmailToText,
  summarizeSentEmail,
} from './sent-email.ts';

const UNSUBSCRIBE_URL = 'https://api.example.test/v1/outreach/unsubscribe?token=v1.org_a.cct_b.jrn_c.1.sig';

async function renderWelcome() {
  return renderEmail(
    BUILT_IN_EMAIL_TEMPLATE,
    {
      format: 'markdown',
      body: [
        'Hei {{name}}, og velkommen!',
        '',
        'Du har 7 dager gratis til å prøve.',
        '',
        '[Lag din første threll](https://app.example.test/new)',
        '',
        'Med vennlig hilsen  ',
        'Thea',
      ].join('\n'),
    },
    {
      name: 'Kari Nordmann',
      orgName: 'Acme',
      customFields: {},
      subject: 'Velkommen til Acme',
      preheader: 'Ett steg i dag',
      unsubscribeUrl: UNSUBSCRIBE_URL,
    },
  );
}

describe('renderedEmailToText', () => {
  it('separates the paragraphs of a rendered template with blank lines', async () => {
    const { text } = await renderWelcome();
    expect(text).toContain('Hei Kari Nordmann, og velkommen!\n\nDu har 7 dager gratis til å prøve.');
  });

  it('leaves the hidden preheader out of the plain text', async () => {
    const { text } = await renderWelcome();
    expect(text).not.toContain('Ett steg i dag');
    expect(text.startsWith('Hei Kari Nordmann')).toBe(true);
  });

  it('keeps the address of a link whose label is not the address itself', async () => {
    const { text } = await renderWelcome();
    expect(text).toContain('Lag din første threll (https://app.example.test/new)');
    expect(text).toContain(`Unsubscribe (${UNSUBSCRIBE_URL})`);
  });

  it('does not repeat an address that is already the link label', () => {
    expect(renderedEmailToText('<p><a href="https://example.test/">example.test</a></p>')).toBe('example.test');
  });

  it('never rebuilds a tag that inline formatting splits apart, so the pieces stay inert text', () => {
    expect(renderedEmailToText('<p>Hei <scr<b>ipt>alert(1)</scr</b>ipt> der</p>')).toBe('Hei alert(1) der');
    expect(renderedEmailToText('<p><<i>b>fet</p>')).toBe('<b>fet');
  });

  it('drops inline formatting without leaving doubled or stray spaces', () => {
    expect(renderedEmailToText('<p><b> Hei</b> <i>der</i>, <strong>velkommen</strong>!</p>')).toBe('Hei der, velkommen!');
  });

  it('keeps a hard line break inside a paragraph as a single newline', () => {
    expect(renderedEmailToText('<p>Med vennlig hilsen<br>Thea</p><p>Neste</p>')).toBe(
      'Med vennlig hilsen\nThea\n\nNeste',
    );
  });
});

describe('summarizeSentEmail', () => {
  it('reads the subject and preheader the template rendered into the email', async () => {
    const { html } = await renderWelcome();
    expect(summarizeSentEmail(html)).toEqual({ subject: 'Velkommen til Acme', preview: 'Ett steg i dag' });
  });

  it('reports no preview when the hidden block is not the first thing in the body', () => {
    const html =
      '<html><head><title>Hei</title></head><body><p>Synlig</p><div style="display:none">Skjult</div></body></html>';
    expect(summarizeSentEmail(html)).toEqual({ subject: 'Hei', preview: null });
  });

  it('reports nulls for html without a title or body', () => {
    expect(summarizeSentEmail('<p>Bare tekst</p>')).toEqual({ subject: null, preview: null });
  });
});

describe('disableUnsubscribeLinks', () => {
  it('turns the signed unsubscribe link into plain text so a teammate cannot unsubscribe the contact from a preview', async () => {
    const { html } = await renderWelcome();
    const safe = disableUnsubscribeLinks(html);
    expect(safe).not.toContain('/v1/outreach/unsubscribe');
    expect(safe).toMatch(new RegExp(`<a ${DISABLED_UNSUBSCRIBE_ATTRIBUTE} aria-disabled="true"[^>]*>Unsubscribe</a>`));
    expect(safe).toContain('href="https://app.example.test/new"');
  });

  it('handles single-quoted hrefs', () => {
    expect(disableUnsubscribeLinks(`<a class="x" href='${UNSUBSCRIBE_URL}'>Meld deg av</a>`)).toBe(
      `<a class="x" ${DISABLED_UNSUBSCRIBE_ATTRIBUTE} aria-disabled="true">Meld deg av</a>`,
    );
  });
});
