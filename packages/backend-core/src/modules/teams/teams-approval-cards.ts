import type { ApprovalView } from '../operator-bridge/bridge-approval-reader.ts';
import type {
  ApprovalOutcome,
  CmsDraftApprovalSnapshot,
  CmsEntryPublishedSnapshot,
  CmsGroupParentSnapshot,
  JourneyNoticeSnapshot,
  KbCandidateApprovalSnapshot,
  MergeProposalApprovalSnapshot,
  OutreachProposalApprovalSnapshot,
  SocialDraftApprovalSnapshot,
  SocialSetParentSnapshot,
} from '../operator-bridge/bridge-approvals.ts';
import type { TeamsActivity } from './teams-api.client.ts';
import { ADAPTIVE_CARD_TYPE, escapeCardText } from './teams-projection.ts';
import { TEAMS_VERB_APPROVE, TEAMS_VERB_DISMISS } from './teams.constants.ts';

const MAX_DRAFT_CHARS = 3_000;
const SOCIAL_PREVIEW_MAX_LINES = 5;
const SOCIAL_PREVIEW_MAX_CHARS = 400;

type CardElement = Record<string, unknown>;

interface CardContent {
  headline: string;
  body: CardElement[];
  links: Array<{ title: string; url: string }>;
}

const cardText = escapeCardText;

function headline(text: string): CardElement {
  return { type: 'TextBlock', text: cardText(text), weight: 'Bolder', size: 'Medium', wrap: true };
}

function note(text: string): CardElement {
  return { type: 'TextBlock', text: cardText(text), wrap: true, isSubtle: true, spacing: 'Small' };
}

function facts(entries: Array<[string, string | null | undefined]>): CardElement | null {
  const kept = entries.filter((e): e is [string, string] => !!e[1]);
  if (kept.length === 0) return null;
  return { type: 'FactSet', facts: kept.map(([title, value]) => ({ title, value: cardText(value) })) };
}

function quoted(text: string): CardElement {
  return {
    type: 'Container',
    style: 'emphasis',
    items: [{ type: 'TextBlock', text: cardText(text), wrap: true }],
  };
}

function httpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function truncated(text: string, max: number, marker: string): string {
  const head = text.slice(0, max);
  const atWord = head.lastIndexOf(' ');
  const cut = text.length > max && atWord > max / 2 ? head.slice(0, atWord) : head;
  return `${cut.trimEnd()} … ${marker}`;
}

function clip(text: string, max: number, marker: string): string {
  return text.length <= max ? text : truncated(text, max, marker);
}

function socialPreview(body: string): string {
  const lines = body.split('\n');
  const head = lines.slice(0, SOCIAL_PREVIEW_MAX_LINES).join('\n');
  if (lines.length <= SOCIAL_PREVIEW_MAX_LINES && head.length <= SOCIAL_PREVIEW_MAX_CHARS) return head;
  return truncated(head, SOCIAL_PREVIEW_MAX_CHARS, '(read the full post in Munin)');
}

function isAngle(label: string | null): label is string {
  return !!label && label !== 'single';
}

function compact(elements: Array<CardElement | null>): CardElement[] {
  return elements.filter((e): e is CardElement => e !== null);
}

function mergeContent(snap: MergeProposalApprovalSnapshot): CardContent {
  return {
    headline: '👥 Duplicate contacts — merge proposed',
    body: compact([
      facts([
        ['A', snap.contactALabel],
        ['B', snap.contactBLabel],
        ['Keep', `${snap.keeperLabel} · ${snap.confidence} confidence`],
      ]),
    ]),
    links: [],
  };
}

function outreachContent(snap: OutreachProposalApprovalSnapshot): CardContent {
  return {
    headline: snap.journeyLabel
      ? `📤 Journey step awaiting approval — ${snap.journeyLabel}`
      : `📤 Outreach draft awaiting approval — ${snap.kind} for ${snap.campaignName}`,
    body: compact([
      facts([
        ['To', snap.contactLabel],
        ['Subject', snap.draftSubject],
      ]),
      quoted(clip(snap.draftBody, MAX_DRAFT_CHARS, '(truncated — open the full draft in Munin)')),
    ]),
    links: [],
  };
}

function kbContent(snap: KbCandidateApprovalSnapshot): CardContent {
  const revises = snap.revisesDocumentTitle;
  if (revises !== null && revises !== undefined) {
    return {
      headline: `📚 KB change awaiting review — ${snap.title}`,
      body: compact([
        facts([['Revises', revises]]),
        note('Publishing writes a new version of that document — review the diff in Munin.'),
      ]),
      links: [],
    };
  }
  return {
    headline: `📚 KB draft awaiting review — ${snap.title}`,
    body: compact([
      snap.proposedTargetSpaceSlug
        ? facts([['Proposed space', snap.proposedTargetSpaceSlug]])
        : note('No target space proposed — pick one when publishing.'),
      snap.sourceConversationId ? note('Drafted from a resolved conversation.') : null,
    ]),
    links: [],
  };
}

function socialContent(snap: SocialDraftApprovalSnapshot): CardContent {
  const platform = snap.platformName;
  const shareUrl = httpUrl(snap.shareUrl);
  return {
    headline: isAngle(snap.variantLabel)
      ? `📝 ${snap.variantLabel} angle — ${platform} post awaiting review`
      : `📝 ${platform} post awaiting review`,
    body: compact([
      note(
        snap.postsAsPage
          ? `Publishing posts it as your organisation's ${platform} page, not under your name.`
          : `Publishing posts it to your own ${platform} account.`,
      ),
      quoted(socialPreview(snap.body)),
      note(`${snap.bodyChars} of ${snap.maxBodyChars} characters`),
    ]),
    links: shareUrl ? [{ title: 'Open link', url: shareUrl }] : [],
  };
}

function cmsContent(snap: CmsDraftApprovalSnapshot): CardContent {
  const meta = [
    snap.collectionName,
    snap.locale,
    snap.slug,
    snap.wordCount === null ? null : `${snap.wordCount} words`,
  ].filter((v): v is string => !!v);
  const liveUrl = httpUrl(snap.liveUrl);
  return {
    headline: snap.pending ? `📄 CMS draft awaiting review — ${snap.title}` : `📄 ${snap.title}`,
    body: compact([
      note(meta.join(' · ')),
      snap.pending ? note('Publishing makes it live — read the entry in Munin first.') : null,
    ]),
    links: liveUrl ? [{ title: 'Read it live', url: liveUrl }] : [],
  };
}

function contentFor(view: ApprovalView): CardContent {
  switch (view.subjectType) {
    case 'crm_merge_proposal':
      return mergeContent(view.snapshot);
    case 'outreach_proposal':
      return outreachContent(view.snapshot);
    case 'cms_draft_entry':
      return cmsContent(view.snapshot);
    case 'social_post_draft':
      return socialContent(view.snapshot);
    case 'kb_curation_candidate':
      return kbContent(view.snapshot);
  }
}

export function approvalResolvedText(outcome: ApprovalOutcome, decidedByName: string | null): string {
  const by = decidedByName ? ` by ${decidedByName}` : '';
  switch (outcome) {
    case 'applied':
      return `✅ Merge applied${by}`;
    case 'sent':
      return `✅ Approved — email sent${by}`;
    case 'published':
      return `✅ Published to the knowledge base${by}`;
    case 'posted':
      return `✅ Posted${by}`;
    case 'posted_externally':
      return `✅ Marked as posted${by}`;
    case 'entry_published':
      return `🚀 Published${by}`;
    case 'archived':
      return `🗃️ Archived${by}`;
    case 'scheduled':
      return `⏰ Scheduled to publish${by}`;
    case 'publish_failed':
      return decidedByName
        ? `⚠️ The platform refused the post — attempted by ${decidedByName}`
        : '⚠️ The platform refused the post';
    case 'dismissed':
      return `🚫 Dismissed${by}`;
    case 'withdrawn':
      return `↩️ Withdrawn by the agent${by}`;
  }
}

export function approvalCard(view: ApprovalView): Record<string, unknown> {
  const content = contentFor(view);
  const dashboardUrl = view.snapshot.dashboardUrl;
  const decisions = view.resolution
    ? []
    : [
        ...(view.approveLabel
          ? [
              {
                type: 'Action.Execute',
                title: view.approveLabel,
                verb: TEAMS_VERB_APPROVE,
                style: 'positive',
                data: { approval: view.value },
              },
            ]
          : []),
        {
          type: 'Action.Execute',
          title: 'Dismiss',
          verb: TEAMS_VERB_DISMISS,
          style: 'destructive',
          data: { approval: view.value },
        },
      ];
  const resolved = view.resolution
    ? [
        {
          type: 'TextBlock',
          text: cardText(approvalResolvedText(view.resolution.outcome, view.resolution.decidedByName)),
          weight: 'Bolder',
          wrap: true,
          separator: true,
        },
      ]
    : [];
  return {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.5',
    body: [headline(content.headline), ...content.body, ...resolved],
    actions: [
      ...decisions,
      ...content.links.map((l) => ({ type: 'Action.OpenUrl', title: l.title, url: l.url })),
      { type: 'Action.OpenUrl', title: 'Review in Munin', url: dashboardUrl },
    ],
  };
}

export function approvalCardSummary(view: ApprovalView): string {
  return contentFor(view).headline;
}

export function approvalCardActivity(view: ApprovalView): TeamsActivity {
  return {
    type: 'message',
    summary: approvalCardSummary(view),
    attachments: [{ contentType: ADAPTIVE_CARD_TYPE, content: approvalCard(view) }],
  };
}

function parentActivity(
  lines: { headline: string; detail: string | null },
  reviewUrl: string | null,
  linkTitle = 'Review in Munin',
): TeamsActivity {
  const card = {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.5',
    body: compact([headline(lines.headline), lines.detail ? note(lines.detail) : null]),
    actions: reviewUrl ? [{ type: 'Action.OpenUrl', title: linkTitle, url: reviewUrl }] : [],
  };
  return {
    type: 'message',
    summary: lines.headline,
    attachments: [{ contentType: ADAPTIVE_CARD_TYPE, content: card }],
  };
}

export function outreachParentActivity(name: string, pendingCount: number, reviewUrl: string): TeamsActivity {
  if (pendingCount === 0) {
    return parentActivity({ headline: `✅ All outreach drafts handled — ${name}`, detail: null }, reviewUrl);
  }
  const noun = pendingCount === 1 ? 'draft' : 'drafts';
  return parentActivity(
    { headline: `📤 Outreach drafts awaiting approval — ${name}`, detail: `${pendingCount} ${noun} pending` },
    reviewUrl,
  );
}

export function outreachParentMovedActivity(name: string): TeamsActivity {
  return parentActivity(
    { headline: `📤 Outreach drafts — ${name}`, detail: 'Continued in a newer post below.' },
    null,
  );
}

export function cmsGroupParentActivity(snap: CmsGroupParentSnapshot): TeamsActivity {
  if (snap.pendingLocales.length === 0) {
    return parentActivity(
      { headline: `✅ All ${snap.localeCount} locales handled — ${snap.title}`, detail: null },
      snap.dashboardUrl,
    );
  }
  return parentActivity(
    {
      headline: `📄 ${snap.title} — ${snap.localeCount} locales awaiting review`,
      detail: `${snap.pendingLocales.join(' · ')} pending`,
    },
    snap.dashboardUrl,
  );
}

export function socialSetParentActivity(snap: SocialSetParentSnapshot): TeamsActivity {
  const platform = snap.platformName;
  const angles = snap.angles.filter(isAngle);
  if (snap.postedVariantLabel) {
    const by = snap.postedByName ? ` by ${snap.postedByName}` : '';
    const head = `✅ ${platform} post published — variant ${snap.postedVariantLabel}${by}`;
    if (snap.pendingCount === 0) {
      const rest = snap.variantCount - 1;
      const noun = rest === 1 ? 'variant was' : 'variants were';
      return parentActivity({ headline: head, detail: `The other ${rest} ${noun} dismissed.` }, snap.dashboardUrl);
    }
    const others = snap.pendingCount === 1 ? 'variant is' : 'variants are';
    return parentActivity(
      {
        headline: head,
        detail: `⚠️ ${snap.pendingCount} other ${others} still open — dismiss what you are not using, or it can go out twice.`,
      },
      snap.dashboardUrl,
    );
  }
  if (snap.pendingCount === 0) {
    return parentActivity({ headline: `✅ All variants handled — ${platform} post`, detail: null }, snap.dashboardUrl);
  }
  return parentActivity(
    {
      headline:
        angles.length === snap.variantCount
          ? `📝 ${platform} post — ${snap.variantCount} angles awaiting review`
          : `📝 ${platform} post — ${snap.variantCount} variants awaiting review`,
      detail:
        angles.length > 0
          ? `${angles.join(' · ')} — publish one, dismiss the rest`
          : `Publish one, dismiss the rest · ${snap.pendingCount} pending`,
    },
    snap.dashboardUrl,
  );
}

const GUARDRAIL_METRIC_LABEL: Record<string, string> = {
  bounce: 'bounce rate',
  unsubscribe: 'unsubscribe rate',
  failed_step: 'failed-step rate',
};

export function journeyNoticeActivity(snap: JourneyNoticeSnapshot): TeamsActivity {
  if (snap.approvalTitle) {
    return parentActivity(
      { headline: `✋ Journey approval needed — ${snap.journeyName}`, detail: snap.approvalTitle },
      snap.dashboardUrl,
      'Decide in Munin',
    );
  }
  const where = snap.nodeId ? `step ${snap.nodeId} of ${snap.journeyName}` : snap.journeyName;
  const metric = snap.metric ? (GUARDRAIL_METRIC_LABEL[snap.metric] ?? snap.metric) : 'a guardrail';
  return parentActivity(
    {
      headline: `🛑 Journey paused by its guardrails — ${where}`,
      detail: `${metric} reached ${snap.rate ?? '?'}%. Nothing more is sent from it until someone resumes it.`,
    },
    snap.dashboardUrl,
  );
}

export function cmsEntryPublishedActivity(snap: CmsEntryPublishedSnapshot): TeamsActivity {
  const meta = [snap.collectionSlug, snap.locale].filter((v): v is string => !!v);
  return parentActivity(
    { headline: `🚀 Published — ${snap.title}`, detail: meta.length > 0 ? meta.join(' · ') : null },
    httpUrl(snap.url),
    'Read it live',
  );
}
