import { describe, expect, it } from 'vitest';
import type { ApprovalView } from '../operator-bridge/bridge-approval-reader.ts';
import { approvalCardActivity } from './teams-approval-cards.ts';

interface Card {
  body: Array<{ type: string; text?: string; items?: Array<{ text: string }> }>;
  actions: Array<{ type: string; title: string; verb?: string; url?: string; data?: { approval: string } }>;
}

function outreachView(draftBody: string): ApprovalView {
  return {
    subjectType: 'outreach_proposal',
    subjectId: 'opr_1',
    value: 'outreach_proposal:opr_1#abc',
    approveLabel: 'Approve & send',
    resolution: null,
    snapshot: {
      kind: 'initial',
      campaignName: 'Spring *launch*',
      contactLabel: 'Ola Nordmann (ola@example.no)',
      draftSubject: 'Hello',
      draftBody,
      dashboardUrl: 'https://munin.example.test/dashboard/review/opr_1',
    },
  };
}

function socialView(body: string): ApprovalView {
  return {
    subjectType: 'social_post_draft',
    subjectId: 'spd_1',
    value: 'social_post_draft:spd_1#fp',
    approveLabel: null,
    resolution: null,
    snapshot: {
      platformName: 'LinkedIn',
      postsAsPage: true,
      variantLabel: 'contrarian',
      body,
      shareUrl: 'javascript:alert(1)',
      bodyChars: body.length,
      maxBodyChars: 3000,
      dashboardUrl: 'https://munin.example.test/dashboard/review/spd_1',
    },
  };
}

function cardFor(view: ApprovalView): Card {
  return approvalCardActivity(view).attachments![0]!.content as Card;
}

function quotedText(card: Card): string {
  return card.body.find((b) => b.type === 'Container')!.items![0]!.text;
}

describe('approvalCard', () => {
  it('escapes markdown in agent-written text so it cannot restyle the card', () => {
    const card = cardFor(outreachView('hi'));
    expect(card.body[0]!.text).toContain('Spring \\*launch\\*');
  });

  it('cuts a long draft at a word and says where to read the rest', () => {
    const card = cardFor(outreachView(`${'word '.repeat(2000)}end`));
    const text = quotedText(card);
    expect(text.length).toBeLessThan(3_100);
    expect(text).toMatch(/word … \(truncated — open the full draft in Munin\)$/);
  });

  it('keeps a short draft whole', () => {
    expect(quotedText(cardFor(outreachView('Short and sweet.')))).toBe(
      'Short and sweet.',
    );
  });

  it('previews only the first lines of a social post', () => {
    const body = ['one', 'two', 'three', 'four', 'five', 'six'].join('\n');
    const text = quotedText(cardFor(socialView(body)));
    expect(text).toContain('five');
    expect(text).not.toContain('six');
    expect(text).toContain('(read the full post in Munin)');
  });

  it('offers only Dismiss when there is no approve label, and drops non-http links', () => {
    const card = cardFor(socialView('Post'));
    expect(card.actions.map((a) => a.title)).toEqual(['Dismiss', 'Review in Munin']);
    expect(card.actions[0]!.data?.approval).toBe('social_post_draft:spd_1#fp');
  });

  it('removes the decision buttons and names the decider once resolved', () => {
    const view = { ...outreachView('hi'), resolution: { outcome: 'sent' as const, decidedByName: 'Kari Nordmann' } };
    const card = cardFor(view);
    expect(card.actions.filter((a) => a.type === 'Action.Execute')).toEqual([]);
    expect(card.body.at(-1)!.text).toBe('✅ Approved — email sent by Kari Nordmann');
  });

  it('wraps the card as an Adaptive Card attachment with a summary', () => {
    const activity = approvalCardActivity(outreachView('hi'));
    expect(activity.summary).toContain('Outreach draft awaiting approval');
    expect(activity.attachments![0]!.contentType).toBe('application/vnd.microsoft.card.adaptive');
  });
});
