import { HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Db } from '@getmunin/db';
import { ActorIdentity, readApiBaseUrl, withContext, type RequestContext } from '@getmunin/core';
import { CmsConflictError, CmsInvalidError } from '../cms/cms.service.ts';
import { CrmInvalidError } from '../crm/crm.service.ts';
import { KbConflictError, KbInvalidError, KbNotFoundError } from '../kb/kb.service.ts';
import {
  CHANNELS_REQUIRING_HUMAN_APPROVAL,
  OutreachInvalidError,
} from '../outreach/outreach.service.ts';
import type { ApprovalSubjectType } from './bridge-approvals.ts';

export interface MergeProposalDecider {
  applyMergeProposal(input: { id: string; fingerprint: string }): Promise<unknown>;
  dismissMergeProposal(input: { id: string }): Promise<unknown>;
}

export interface OutreachProposalDecider {
  getProposal(id: string): Promise<{ delivery?: { channelType: string } | null }>;
  approveProposal(
    id: string,
    opts: { publicBaseUrl: string; fingerprint: string },
  ): Promise<unknown>;
  dismissProposal(input: { id: string }): Promise<unknown>;
}

export interface KbCandidateDecider {
  getCurationCandidate(id: string): Promise<{ proposedTargetSpaceSlug: string | null }>;
  publishCurationCandidate(input: {
    candidateDocumentId: string;
    targetSpaceSlug: string;
    ifVersion: number;
  }): Promise<unknown>;
  getDocument(id: string): Promise<{ id: string; version: number }>;
  dismissCurationCandidate(input: { id: string; ifVersion: number }): Promise<unknown>;
}

export interface CmsDraftDecider {
  publishEntry(input: { id: string; ifVersion: number }): Promise<unknown>;
  archiveEntry(input: { id: string; ifVersion: number }): Promise<unknown>;
}

export interface SocialDraftDecider {
  publishDraft(id: string, opts?: { fingerprint?: string | null }): Promise<unknown>;
  dismissDraft(id: string, reason?: string | null): Promise<unknown>;
}

export interface ApprovalDeciders {
  crm: MergeProposalDecider;
  outreach: OutreachProposalDecider;
  kb: KbCandidateDecider;
  social: SocialDraftDecider;
  cms: CmsDraftDecider;
}

export type ApprovalDecision = 'approve' | 'dismiss';

export type ApprovalExecution =
  | { kind: 'done' }
  | { kind: 'needs_dashboard'; channelType: string }
  | { kind: 'stale_card' }
  | { kind: 'rejected'; message: string }
  | { kind: 'failed'; error: unknown };

type Decided = Exclude<ApprovalExecution, { kind: 'rejected' } | { kind: 'failed' }>;

function isRejection(err: unknown): err is Error {
  return (
    err instanceof CmsInvalidError ||
    err instanceof CmsConflictError ||
    err instanceof CrmInvalidError ||
    err instanceof OutreachInvalidError ||
    err instanceof KbInvalidError ||
    err instanceof KbConflictError ||
    err instanceof KbNotFoundError ||
    err instanceof HttpException
  );
}

export class BridgeApprovalExecutor {
  constructor(
    private readonly db: Db,
    private readonly deciders: ApprovalDeciders,
  ) {}

  async execute(input: {
    orgId: string;
    userId: string;
    subject: { subjectType: ApprovalSubjectType; subjectId: string; fingerprint: string | null };
    decision: ApprovalDecision;
  }): Promise<ApprovalExecution> {
    const actor = new ActorIdentity(
      'user',
      input.userId,
      input.orgId,
      ['*'],
      ['admin'],
      undefined,
      undefined,
      undefined,
      input.userId,
    );
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
        const ctx: RequestContext = { db: tx, actor, correlationId: randomUUID() };
        return await withContext(ctx, () => this.decide(input.subject, input.decision === 'approve'));
      });
    } catch (err) {
      if (isRejection(err)) return { kind: 'rejected', message: err.message };
      return { kind: 'failed', error: err };
    }
  }

  private async decide(
    subject: { subjectType: ApprovalSubjectType; subjectId: string; fingerprint: string | null },
    approve: boolean,
  ): Promise<Decided> {
    const { crm, outreach, kb, social, cms } = this.deciders;
    switch (subject.subjectType) {
      case 'crm_merge_proposal':
        if (approve) {
          await crm.applyMergeProposal({ id: subject.subjectId, fingerprint: subject.fingerprint ?? '' });
        } else {
          await crm.dismissMergeProposal({ id: subject.subjectId });
        }
        return { kind: 'done' };
      case 'outreach_proposal':
        if (approve) {
          const proposal = await outreach.getProposal(subject.subjectId);
          const channelType = proposal.delivery?.channelType ?? 'email';
          if (CHANNELS_REQUIRING_HUMAN_APPROVAL.includes(channelType)) {
            return { kind: 'needs_dashboard', channelType };
          }
          await outreach.approveProposal(subject.subjectId, {
            publicBaseUrl: readApiBaseUrl(),
            fingerprint: subject.fingerprint ?? '',
          });
        } else {
          await outreach.dismissProposal({ id: subject.subjectId });
        }
        return { kind: 'done' };
      case 'cms_draft_entry': {
        const version = subject.fingerprint ? Number(subject.fingerprint) : NaN;
        if (!Number.isInteger(version)) return { kind: 'stale_card' };
        if (approve) {
          await cms.publishEntry({ id: subject.subjectId, ifVersion: version });
        } else {
          await cms.archiveEntry({ id: subject.subjectId, ifVersion: version });
        }
        return { kind: 'done' };
      }
      case 'social_post_draft':
        if (approve) {
          await social.publishDraft(subject.subjectId, { fingerprint: subject.fingerprint });
        } else {
          await social.dismissDraft(subject.subjectId);
        }
        return { kind: 'done' };
      case 'kb_curation_candidate': {
        if (approve) {
          const candidate = await kb.getCurationCandidate(subject.subjectId);
          if (!candidate.proposedTargetSpaceSlug) {
            throw new KbInvalidError(
              'this draft has no proposed target space — publish it from the dashboard where you can pick one',
            );
          }
          await kb.publishCurationCandidate({
            candidateDocumentId: subject.subjectId,
            targetSpaceSlug: candidate.proposedTargetSpaceSlug,
            ifVersion: Number(subject.fingerprint),
          });
        } else {
          const doc = await kb.getDocument(subject.subjectId);
          await kb.dismissCurationCandidate({ id: doc.id, ifVersion: doc.version });
        }
        return { kind: 'done' };
      }
    }
  }
}
