import type {
  ApprovalDeciders,
  CmsDraftDecider,
  KbCandidateDecider,
  MergeProposalDecider,
  OutreachProposalDecider,
  SocialDraftDecider,
} from '../operator-bridge/bridge-approval-executor.ts';

function unused(): Promise<never> {
  return Promise.reject(new Error('approval decider not wired in this test'));
}

export function unusedApprovalDeciders(): ApprovalDeciders {
  const crm: MergeProposalDecider = { applyMergeProposal: unused, dismissMergeProposal: unused };
  const outreach: OutreachProposalDecider = {
    getProposal: unused,
    approveProposal: unused,
    dismissProposal: unused,
  };
  const kb: KbCandidateDecider = {
    getCurationCandidate: unused,
    publishCurationCandidate: unused,
    getDocument: unused,
    dismissCurationCandidate: unused,
  };
  const social: SocialDraftDecider = { publishDraft: unused, dismissDraft: unused };
  const cms: CmsDraftDecider = { publishEntry: unused, archiveEntry: unused };
  return { crm, outreach, kb, social, cms };
}
