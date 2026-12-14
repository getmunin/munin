import { describe, expect, it } from 'vitest';
import { approvalOutcomeFor, approvalSubjectRef, notificationStep } from './bridge-approvals.ts';

const open = { resolvedAt: null };
const resolved = { resolvedAt: new Date('2026-12-01T00:00:00Z') };

describe('notificationStep', () => {
  it('posts a new card when a proposal arrives with no card yet', () => {
    expect(
      notificationStep({ eventType: 'outreach.proposal.created', subjectType: 'outreach_proposal', card: null }),
    ).toEqual({ kind: 'post' });
  });

  it('refreshes an existing card on any non-terminal event', () => {
    expect(
      notificationStep({ eventType: 'outreach.proposal.updated', subjectType: 'outreach_proposal', card: open }),
    ).toEqual({ kind: 'refresh' });
  });

  it.each(['outreach.proposal.updated', 'social.post_draft.revised', 'cms.entry.updated'])(
    'never posts a fresh card for a revision event (%s) without one',
    (eventType) => {
      expect(notificationStep({ eventType, subjectType: 'outreach_proposal', card: null })).toEqual({
        kind: 'ignore',
      });
    },
  );

  it('ignores a terminal event when there was never a card to resolve', () => {
    expect(
      notificationStep({ eventType: 'outreach.proposal.sent', subjectType: 'outreach_proposal', card: null }),
    ).toEqual({ kind: 'ignore' });
  });

  it('resolves an open card on a terminal event', () => {
    expect(
      notificationStep({ eventType: 'crm.merge_proposal.applied', subjectType: 'crm_merge_proposal', card: open }),
    ).toEqual({ kind: 'resolve', outcome: 'applied' });
  });

  it('does not resolve an already resolved card twice', () => {
    expect(
      notificationStep({ eventType: 'social.post_draft.dismissed', subjectType: 'social_post_draft', card: resolved }),
    ).toEqual({ kind: 'ignore' });
  });

  it('re-resolves a CMS card because an entry can move between published, scheduled and archived', () => {
    expect(
      notificationStep({ eventType: 'cms.entry.archived', subjectType: 'cms_draft_entry', card: resolved }),
    ).toEqual({ kind: 'resolve', outcome: 'archived' });
  });
});

describe('approvalOutcomeFor', () => {
  it('maps a CMS delete to a dismissed card', () => {
    expect(approvalOutcomeFor('cms.entry.deleted')).toBe('dismissed');
  });

  it('has no outcome for a proposal event', () => {
    expect(approvalOutcomeFor('kb.curation_candidate.proposed')).toBeNull();
  });
});

describe('approvalSubjectRef', () => {
  it('skips a CMS entry created outside draft', () => {
    expect(approvalSubjectRef('cms.entry.created', { entryId: 'e1', status: 'published' })).toBeNull();
  });

  it('skips a republish of an already published entry', () => {
    expect(
      approvalSubjectRef('cms.entry.published', { entryId: 'e1', previousStatus: 'published' }),
    ).toBeNull();
  });

  it('reads the outreach proposal id from proposalId', () => {
    expect(approvalSubjectRef('outreach.proposal.created', { proposalId: 'p1' })).toEqual({
      subjectType: 'outreach_proposal',
      subjectId: 'p1',
    });
  });
});
