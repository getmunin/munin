'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { api, ApiError } from '../../api';
import { notify } from '../../lib/notify';
import { spaceLabel } from '../../lib/space-label';
import {
  prepareImageForUpload,
  uploadToPresigned,
  type PresignedUploadTarget,
} from '../../lib/upload-image';
import { getErrorCode, useTranslateError } from '../../i18n/translate-error';
import { useRealtime, type SubscriptionChannel } from '../../realtime';
import type {
  CmsAssetExpanded,
  CmsDraftDetailDto,
  CmsPreviewLink,
  BroadcastDetailDto,
  OutreachProposalDetailDto,
  QueueItem,
  ScheduledItem,
  SocialDraftEdit,
} from './queue-panes/types';
import {
  clearKey,
  contactLabel,
  feedbackSnippet,
  previewLinkRefreshDelay,
  socialDraftTitle,
} from './inbox-helpers';
import type {
  CmsGroupAction,
  QueueActionError,
  InboxController,
  InboxQueueResponse,
  ReviewWireItem,
  LiveSummary,
} from './inbox-types';
import type { ReviewOrder } from './review-queue';

export const DEFAULT_CURATION_TARGET_SPACE = 'support-faq';

function useQueueBuilder() {
  const tQueue = useTranslations('dashboard.overview.queue');

  return useCallback(
    (waiting: ReviewWireItem[]): QueueItem[] =>
      waiting.flatMap<QueueItem>((item) => {
        if (item.kind === 'kb') {
          const k = item.raw;
          return [
            {
              kind: 'kb',
              id: item.id,
              title: k.title,
              snippet: k.revisesDocumentId
                ? tQueue('kbSnippetRevision', { title: k.revisesDocumentTitle ?? k.title })
                : tQueue('kbSnippetProposed', {
                    space: spaceLabel(k.proposedTargetSpaceSlug ?? DEFAULT_CURATION_TARGET_SPACE),
                  }),
              createdAt: item.at,
              raw: k,
            },
          ];
        }
        if (item.kind === 'crm') {
          const c = item.raw;
          return [
            {
              kind: 'crm',
              id: item.id,
              title: `${contactLabel(c.contactA)} ↔ ${contactLabel(c.contactB)}`,
              snippet: tQueue('crmSnippet', { confidence: c.confidence }),
              createdAt: item.at,
              raw: c,
            },
          ];
        }
        if (item.kind === 'outreach') {
          const o = item.raw;
          return [
            {
              kind: 'outreach',
              id: item.id,
              title: o.draftSubject ?? (o.journey?.name ?? o.campaign?.name) ?? tQueue('outreachDraftFallback'),
              snippet:
                o.delivery?.destination ??
                o.contact?.email ??
                (o.journey?.name ?? o.campaign?.name) ??
                tQueue('outreachDraftFallback'),
              createdAt: item.at,
              raw: o,
            },
          ];
        }
        if (item.kind === 'broadcast') {
          const b = item.raw;
          return [
            {
              kind: 'broadcast',
              id: item.id,
              title: b.subject,
              snippet: tQueue('broadcastSnippet', { name: b.name }),
              createdAt: item.at,
              raw: b,
            },
          ];
        }
        if (item.kind === 'cms') {
          const c = item.raw;
          return [
            {
              kind: 'cms',
              id: item.id,
              title: c.title ?? tQueue('cmsUntitled'),
              snippet:
                c.wordCount != null
                  ? tQueue('cmsSnippet', {
                      collection: c.collectionName,
                      wordCount: c.wordCount,
                    })
                  : tQueue('cmsSnippetNoBody', { collection: c.collectionName }),
              createdAt: item.at,
              raw: c,
            },
          ];
        }
        if (item.kind === 'social') {
          const d = item.raw;
          return [
            {
              kind: 'social',
              id: item.id,
              title: socialDraftTitle(d.body, tQueue('socialUntitled')),
              snippet: tQueue('socialSnippet', {
                platform: d.platform,
                label: d.variantLabel,
                chars: d.bodyChars,
                max: d.maxBodyChars,
              }),
              createdAt: item.at,
              raw: d,
            },
          ];
        }
        return [
          {
            kind: 'feedback',
            id: item.id,
            title: item.raw.title,
            snippet: feedbackSnippet(item.raw, tQueue),
            createdAt: item.at,
            raw: item.raw,
          },
        ];
      }),
    [tQueue],
  );
}

function useScheduledBuilder() {
  const tSched = useTranslations('dashboard.overview.scheduled');

  return useCallback(
    (scheduled: ReviewWireItem[]): ScheduledItem[] =>
      scheduled.flatMap<ScheduledItem>((item) => {
        if (item.kind === 'outreach') {
          const o = item.raw;
          return [
            {
              kind: 'outreach',
              id: item.id,
              title: o.draftSubject ?? (o.journey?.name ?? o.campaign?.name) ?? tSched('outreachUntitled'),
              snippet:
                o.delivery?.destination ?? o.contact?.email ?? tSched('unknownDestination'),
              at: item.at,
              raw: o,
            },
          ];
        }
        if (item.kind === 'broadcast') {
          const b = item.raw;
          return [
            {
              kind: 'broadcast',
              id: item.id,
              title: b.subject,
              snippet: tSched('broadcastDestination', { count: b.approvedAudienceCount ?? 0 }),
              at: item.at,
              raw: b,
            },
          ];
        }
        if (item.kind === 'cms') {
          const c = item.raw;
          return [
            {
              kind: 'cms',
              id: item.id,
              title: c.title ?? tSched('cmsUntitled'),
              snippet: tSched('cmsDestination', { collection: c.collectionName }),
              at: item.at,
              raw: { ...c, scheduledAt: item.at },
            },
          ];
        }
        return [];
      }),
    [tSched],
  );
}

const REVIEW_PAGE_SIZE = 50;
const REVIEW_PAGE_MAX = 1000;

export function useInboxData(order: ReviewOrder = 'newest'): InboxController {
  const buildQueue = useQueueBuilder();
  const buildScheduled = useScheduledBuilder();
  const translateErr = useTranslateError();
  const [items, setItems] = useState<LiveSummary[]>([]);
  const [itemsTotal, setItemsTotal] = useState(0);
  const [limit, setLimit] = useState(REVIEW_PAGE_SIZE);
  const [review, setReview] = useState({
    limit: REVIEW_PAGE_SIZE,
    waitingTotal: 0,
    waitingHasMore: false,
    scheduledTotal: 0,
    scheduledHasMore: false,
  });
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [scheduled, setScheduled] = useState<ScheduledItem[]>([]);
  const [cmsDetails, setCmsDetails] = useState<Record<string, CmsDraftDetailDto>>({});
  const [outreachDetails, setOutreachDetails] = useState<
    Record<string, OutreachProposalDetailDto>
  >({});
  const [broadcastDetails, setBroadcastDetails] = useState<Record<string, BroadcastDetailDto>>({});
  const [cmsPreviewLinks, setCmsPreviewLinks] = useState<Record<string, CmsPreviewLink>>({});
  const [activeQueueItem, setActiveQueueItem] = useState<QueueItem | null>(null);
  const [activeScheduledItem, setActiveScheduledItem] = useState<ScheduledItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ScheduledItem | null>(null);
  const [pendingCounts, setPendingCounts] = useState<Record<string, number>>({});
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [queueDetailErrors, setQueueDetailErrors] = useState<Record<string, string>>({});
  const [queueActionError, setQueueActionError] = useState<QueueActionError>(null);
  const [cmsFocus, setCmsFocus] = useState<{ openId: string | null; referenceId: string | null }>({
    openId: null,
    referenceId: null,
  });
  const viewedProposals = useRef<Set<string>>(new Set());
  const loadSeqRef = useRef(0);

  const beginPending = useCallback((id: string) => {
    setPendingCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  }, []);

  const endPending = useCallback((id: string) => {
    setPendingCounts((prev) => {
      const left = (prev[id] ?? 0) - 1;
      return left > 0 ? { ...prev, [id]: left } : clearKey(prev, id);
    });
  }, []);

  const isPending = useCallback((id: string) => (pendingCounts[id] ?? 0) > 0, [pendingCounts]);

  const loadInbox = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    try {
      const res = await api<InboxQueueResponse>(`/v1/inbox?order=${order}&limit=${limit}`);
      if (seq !== loadSeqRef.current) return;
      setItems(res.live);
      setItemsTotal(res.liveTotal);
      setQueue(buildQueue(res.waiting));
      setScheduled(buildScheduled(res.scheduled));
      setReview({
        limit,
        waitingTotal: res.waitingTotal,
        waitingHasMore: res.waitingHasMore && limit < REVIEW_PAGE_MAX,
        scheduledTotal: res.scheduledTotal,
        scheduledHasMore: res.scheduledHasMore && limit < REVIEW_PAGE_MAX,
      });
      setLoadError(null);
      setHasLoadedOnce(true);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      if (err instanceof ApiError) setLoadError(err);
    }
  }, [buildQueue, buildScheduled, order, limit]);

  const loadMore = useCallback(
    () => setLimit(Math.min(review.limit * 2, REVIEW_PAGE_MAX)),
    [review.limit],
  );

  const retryLoad = useCallback(async () => {
    setRetrying(true);
    try {
      await loadInbox();
    } finally {
      setRetrying(false);
    }
  }, [loadInbox]);

  useEffect(() => {
    if (!loadError) return;
    const id = setInterval(() => {
      void retryLoad();
    }, 30_000);
    return () => clearInterval(id);
  }, [loadError, retryLoad]);

  const clearQueueActionError = useCallback(() => setQueueActionError(null), []);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  const loadCmsDetail = useCallback(async (id: string) => {
    try {
      const doc = await api<CmsDraftDetailDto>(`/v1/cms/drafts/${id}`);
      setCmsDetails((prev) => ({ ...prev, [id]: doc }));
      setQueueDetailErrors((prev) => clearKey(prev, id));
    } catch (err) {
      setQueueDetailErrors((prev) => ({ ...prev, [id]: translateErr(err) }));
    }
  }, [translateErr]);

  const loadOutreachDetail = useCallback(async (id: string) => {
    try {
      const proposal = await api<OutreachProposalDetailDto>(`/v1/outreach/proposals/${id}`);
      setOutreachDetails((prev) => ({ ...prev, [id]: proposal }));
      setQueueDetailErrors((prev) => clearKey(prev, id));
    } catch (err) {
      setQueueDetailErrors((prev) => ({ ...prev, [id]: translateErr(err) }));
    }
  }, [translateErr]);

  const loadBroadcastDetail = useCallback(async (id: string) => {
    try {
      const broadcast = await api<BroadcastDetailDto>(`/v1/outreach/broadcasts/${id}`);
      setBroadcastDetails((prev) => ({ ...prev, [id]: broadcast }));
      setQueueDetailErrors((prev) => clearKey(prev, id));
    } catch (err) {
      setQueueDetailErrors((prev) => ({ ...prev, [id]: translateErr(err) }));
    }
  }, [translateErr]);

  const reloadBroadcastDetail = useCallback(
    async (id: string) => {
      setBroadcastDetails((prev) => clearKey(prev, id));
      setQueueDetailErrors((prev) => clearKey(prev, id));
      await loadBroadcastDetail(id);
    },
    [loadBroadcastDetail],
  );

  const sendBroadcastTest = useCallback(
    async (id: string): Promise<string | null> => {
      try {
        const result = await api<{ sent: true; to: string }>(
          `/v1/outreach/broadcasts/${id}/test`,
          { method: 'POST', body: '{}' },
        );
        return result.to;
      } catch (err) {
        notify.error(translateErr(err));
        return null;
      }
    },
    [translateErr],
  );

  const loadCmsPreviewLink = useCallback(async (id: string) => {
    try {
      const link = await api<CmsPreviewLink>(`/v1/cms/drafts/${id}/preview-link`, {
        method: 'POST',
        body: '{}',
      });
      setCmsPreviewLinks((prev) => ({ ...prev, [id]: link }));
    } catch {
      setCmsPreviewLinks((prev) => ({ ...prev, [id]: { url: null, deliveryUrl: null } }));
    }
  }, []);

  const reloadCmsPreviewLink = useCallback(
    async (id: string) => {
      setCmsPreviewLinks((prev) => clearKey(prev, id));
      await loadCmsPreviewLink(id);
    },
    [loadCmsPreviewLink],
  );

  const reloadQueueDetail = useCallback((id: string) => {
    setQueueDetailErrors((prev) => clearKey(prev, id));
  }, []);

  const focusCmsEntries = useCallback((openId: string | null, referenceId: string | null) => {
    setCmsFocus((prev) =>
      prev.openId === openId && prev.referenceId === referenceId ? prev : { openId, referenceId },
    );
  }, []);

  const activeCmsId = activeQueueItem?.kind === 'cms' ? activeQueueItem.id : null;
  const cmsPreviewId = cmsFocus.openId ?? activeCmsId;
  const cmsDetailId =
    cmsPreviewId ?? (activeScheduledItem?.kind === 'cms' ? activeScheduledItem.id : null);
  const cmsReferenceId = cmsFocus.referenceId;

  useEffect(() => {
    for (const id of [cmsDetailId, cmsReferenceId]) {
      if (id === null) continue;
      if (cmsDetails[id] !== undefined) continue;
      if (queueDetailErrors[id]) continue;
      void loadCmsDetail(id);
    }
  }, [cmsDetailId, cmsReferenceId, cmsDetails, queueDetailErrors, loadCmsDetail]);

  useEffect(() => {
    if (!activeQueueItem || activeQueueItem.kind !== 'outreach') return;
    const id = activeQueueItem.id;
    if (viewedProposals.current.has(id)) return;
    viewedProposals.current.add(id);
    void api(`/v1/outreach/proposals/${id}/viewed`, { method: 'POST' }).catch(() => {
      viewedProposals.current.delete(id);
    });
  }, [activeQueueItem]);

  useEffect(() => {
    if (!activeQueueItem || activeQueueItem.kind !== 'outreach') return;
    const id = activeQueueItem.id;
    if (outreachDetails[id] !== undefined) return;
    if (queueDetailErrors[id]) return;
    void loadOutreachDetail(id);
  }, [activeQueueItem, outreachDetails, queueDetailErrors, loadOutreachDetail]);

  useEffect(() => {
    if (!activeQueueItem || activeQueueItem.kind !== 'broadcast') return;
    const id = activeQueueItem.id;
    if (broadcastDetails[id] !== undefined) return;
    if (queueDetailErrors[id]) return;
    void loadBroadcastDetail(id);
  }, [activeQueueItem, broadcastDetails, queueDetailErrors, loadBroadcastDetail]);

  useEffect(() => {
    if (cmsPreviewId === null) return;
    const id = cmsPreviewId;
    const link = cmsPreviewLinks[id];
    if (link === undefined) {
      void loadCmsPreviewLink(id);
      return;
    }
    const delay = previewLinkRefreshDelay(link, Date.now());
    if (delay === null) return;
    if (delay === 0) {
      setCmsPreviewLinks((prev) => clearKey(prev, id));
      return;
    }
    const timer = setTimeout(() => void loadCmsPreviewLink(id), delay);
    return () => clearTimeout(timer);
  }, [cmsPreviewId, cmsPreviewLinks, loadCmsPreviewLink]);

  const subscriptions = useMemo<SubscriptionChannel[]>(() => [{ channel: 'org' }], []);

  const { status: connectionStatus } = useRealtime(subscriptions, (event) => {
    const matches =
      event.type.startsWith('conversation.') ||
      event.type.startsWith('kb.') ||
      event.type.startsWith('crm.merge_proposal.') ||
      event.type.startsWith('outreach.proposal.') ||
      event.type.startsWith('outreach.broadcast.') ||
      event.type.startsWith('cms.entry.') ||
      event.type.startsWith('feedback.item.');
    if (matches) void loadInbox();
  });

  const wasOfflineRef = useRef(false);
  useEffect(() => {
    if (connectionStatus === 'offline') {
      wasOfflineRef.current = true;
      return;
    }
    if (connectionStatus === 'connected' && wasOfflineRef.current) {
      wasOfflineRef.current = false;
      void loadInbox();
    }
  }, [connectionStatus, loadInbox]);

  const approveQueue = useCallback(
    async (item: QueueItem, sendAt?: string | null) => {
      beginPending(item.id);
      try {
        if (item.kind === 'kb' && item.raw.revisesDocumentId) {
          await api(`/v1/kb/curation/candidates/${item.id}/publish-revision`, {
            method: 'POST',
            body: JSON.stringify({
              ifCandidateVersion: item.raw.version,
              ifDocumentVersion: item.raw.revisesDocumentVersion,
            }),
          });
        } else if (item.kind === 'kb') {
          const targetSlug = item.raw.proposedTargetSpaceSlug ?? DEFAULT_CURATION_TARGET_SPACE;
          await api(`/v1/kb/curation/candidates/${item.id}/publish`, {
            method: 'POST',
            body: JSON.stringify({ targetSpaceSlug: targetSlug, ifVersion: item.raw.version }),
          });
        } else if (item.kind === 'crm') {
          await api(`/v1/crm/merge-proposals/${item.id}/apply`, {
            method: 'POST',
            body: JSON.stringify({ fingerprint: item.raw.mergeFingerprint }),
          });
        } else if (item.kind === 'feedback') {
          await api(`/v1/feedback/${item.id}/approve`, { method: 'POST' });
        } else if (item.kind === 'cms') {
          await api(`/v1/cms/drafts/${item.id}/approve`, { method: 'POST', body: '{}' });
        } else if (item.kind === 'social') {
          await api(`/v1/social/drafts/${item.id}/approve`, { method: 'POST', body: '{}' });
        } else if (item.kind === 'broadcast') {
          const reviewed = broadcastDetails[item.id];
          if (!reviewed) throw new Error('broadcast_not_loaded');
          await api(`/v1/outreach/broadcasts/${item.id}/approve`, {
            method: 'POST',
            body: JSON.stringify({
              fingerprint: reviewed.contentFingerprint,
              ...(sendAt === undefined ? {} : { sendAt }),
            }),
          });
          setBroadcastDetails((prev) => clearKey(prev, item.id));
        } else {
          await api(`/v1/outreach/proposals/${item.id}/approve`, {
            method: 'POST',
            body: JSON.stringify({
              fingerprint: item.raw.draftFingerprint,
              ...(sendAt === undefined ? {} : { sendAt }),
            }),
          });
        }
        setQueueActionError(null);
        await loadInbox();
        setActiveQueueItem(null);
        return true;
      } catch (err) {
        setQueueActionError((prev) => ({
          type: 'approve',
          itemId: item.id,
          message: translateErr(err),
          code: getErrorCode(err),
          attempt:
            prev && prev.type === 'approve' && prev.itemId === item.id
              ? prev.attempt + 1
              : 1,
        }));
        return false;
      } finally {
        endPending(item.id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending, broadcastDetails],
  );

  const publishQueue = useCallback(
    async (item: QueueItem) => {
      if (item.kind !== 'social') return false;
      beginPending(item.id);
      try {
        await api(`/v1/social/drafts/${item.id}/publish`, { method: 'POST', body: '{}' });
        setQueueActionError(null);
        await loadInbox();
        setActiveQueueItem(null);
        return true;
      } catch (err) {
        setQueueActionError((prev) => ({
          type: 'approve',
          itemId: item.id,
          message: translateErr(err),
          code: getErrorCode(err),
          attempt:
            prev && prev.type === 'approve' && prev.itemId === item.id
              ? prev.attempt + 1
              : 1,
        }));
        return false;
      } finally {
        endPending(item.id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const saveQueue = useCallback(
    async (item: QueueItem, body: string) => {
      beginPending(item.id);
      try {
        if (item.kind === 'kb') {
          await api(`/v1/kb/curation/candidates/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ body }),
          });
        } else if (item.kind === 'outreach') {
          await api(`/v1/outreach/proposals/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ draftBody: body }),
          });
        }
        await loadInbox();
      } catch (err) {
        notify.error(translateErr(err));
        throw err;
      } finally {
        endPending(item.id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const saveSocialDraft = useCallback(
    async (item: QueueItem, edit: SocialDraftEdit) => {
      if (item.kind !== 'social') {
        throw new Error(`saveSocialDraft called for non-social item: ${item.kind}`);
      }
      beginPending(item.id);
      try {
        if (edit.body !== undefined) {
          await api(`/v1/social/drafts/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ body: edit.body }),
          });
        }
        if (edit.linkCommentText !== undefined) {
          await api(`/v1/social/drafts/${item.id}/link-placement`, {
            method: 'PATCH',
            body: JSON.stringify({
              linkPlacement: item.raw.linkPlacement,
              linkCommentText: edit.linkCommentText,
            }),
          });
        }
        await loadInbox();
      } catch (err) {
        notify.error(translateErr(err));
        throw err;
      } finally {
        endPending(item.id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const saveCmsDraft = useCallback(
    async (item: QueueItem, data: Record<string, unknown>) => {
      if (item.kind !== 'cms') {
        throw new Error(`saveCmsDraft called for non-cms item: ${item.kind}`);
      }
      beginPending(item.id);
      try {
        const updated = await api<CmsDraftDetailDto>(`/v1/cms/drafts/${item.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ data }),
        });
        setCmsDetails((prev) => ({ ...prev, [item.id]: updated }));
        await loadInbox();
      } catch (err) {
        if (!(err instanceof ApiError && err.fieldErrors.length > 0)) {
          notify.error(translateErr(err));
        }
        throw err;
      } finally {
        endPending(item.id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const uploadCmsAsset = useCallback(
    async (item: QueueItem, file: File): Promise<CmsAssetExpanded> => {
      if (item.kind !== 'cms') {
        throw new Error(`uploadCmsAsset called for non-cms item: ${item.kind}`);
      }
      beginPending(item.id);
      try {
        const prepared = await prepareImageForUpload(file);
        const handle = await api<
          { id: string; publicUrl: string; altText: string | null } & PresignedUploadTarget
        >(`/v1/cms/drafts/${item.id}/assets/upload-request`, {
          method: 'POST',
          body: JSON.stringify({
            name: prepared.name,
            mime: prepared.mime,
            sizeBytes: prepared.blob.size,
          }),
        });
        await uploadToPresigned(handle, prepared);
        const asset = await api<{ id: string; publicUrl: string; altText: string | null }>(
          `/v1/cms/drafts/${item.id}/assets/${handle.id}/complete`,
          { method: 'POST', body: '{}' },
        );
        return { id: asset.id, publicUrl: asset.publicUrl, altText: asset.altText };
      } catch (err) {
        notify.error(translateErr(err));
        throw err;
      } finally {
        endPending(item.id);
      }
    },
    [translateErr, beginPending, endPending],
  );

  const dismissQueue = useCallback(
    async (item: QueueItem) => {
      beginPending(item.id);
      try {
        if (item.kind === 'kb') {
          await api(`/v1/kb/curation/candidates/${item.id}/dismiss`, { method: 'POST' });
        } else if (item.kind === 'crm') {
          await api(`/v1/crm/merge-proposals/${item.id}/dismiss`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
        } else if (item.kind === 'feedback') {
          await api(`/v1/feedback/${item.id}/dismiss`, { method: 'POST' });
        } else if (item.kind === 'cms') {
          await api(`/v1/cms/drafts/${item.id}/dismiss`, { method: 'POST', body: '{}' });
        } else if (item.kind === 'social') {
          await api(`/v1/social/drafts/${item.id}/dismiss`, { method: 'POST', body: '{}' });
        } else if (item.kind === 'broadcast') {
          await api(`/v1/outreach/broadcasts/${item.id}/dismiss`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
        } else {
          await api(`/v1/outreach/proposals/${item.id}/dismiss`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
        }
        setQueueActionError(null);
        await loadInbox();
        setActiveQueueItem(null);
        return true;
      } catch (err) {
        setQueueActionError((prev) => ({
          type: 'dismiss',
          itemId: item.id,
          message: translateErr(err),
          code: getErrorCode(err),
          attempt:
            prev && prev.type === 'dismiss' && prev.itemId === item.id
              ? prev.attempt + 1
              : 1,
        }));
        return false;
      } finally {
        endPending(item.id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const cancelScheduledSend = useCallback(
    async (id: string, reason: string) => {
      beginPending(id);
      try {
        await api(`/v1/outreach/proposals/${id}/cancel-scheduled-send`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        setActiveScheduledItem(null);
        setCancelTarget(null);
        await loadInbox();
      } catch (err) {
        notify.error(translateErr(err));
        throw err;
      } finally {
        endPending(id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const cancelScheduledBroadcast = useCallback(
    async (id: string, reason: string) => {
      beginPending(id);
      try {
        await api(`/v1/outreach/broadcasts/${id}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        setActiveScheduledItem(null);
        setCancelTarget(null);
        await loadInbox();
      } catch (err) {
        notify.error(translateErr(err));
        throw err;
      } finally {
        endPending(id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const cancelScheduledPublish = useCallback(
    async (id: string) => {
      beginPending(id);
      try {
        await api(`/v1/cms/drafts/${id}/unschedule`, { method: 'POST', body: '{}' });
        setCmsDetails((prev) => clearKey(prev, id));
        setActiveScheduledItem(null);
        setCancelTarget(null);
        await loadInbox();
      } catch (err) {
        notify.error(translateErr(err));
        throw err;
      } finally {
        endPending(id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const scheduleQueue = useCallback(
    async (item: QueueItem, scheduledAt: string) => {
      if (item.kind !== 'cms') return;
      beginPending(item.id);
      try {
        await api(`/v1/cms/drafts/${item.id}/schedule`, {
          method: 'POST',
          body: JSON.stringify({ scheduledAt }),
        });
        await loadInbox();
        setActiveQueueItem(null);
      } catch (err) {
        notify.error(translateErr(err));
        throw err;
      } finally {
        endPending(item.id);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const decideCmsGroup = useCallback(
    async (group: CmsGroupAction, action: 'approve' | 'dismiss') => {
      const ids = group.members.map((member) => member.id);
      ids.forEach(beginPending);
      try {
        await api(`/v1/cms/drafts/groups/${group.groupId}/${action}`, {
          method: 'POST',
          body: JSON.stringify({ expected: group.members }),
        });
        setQueueActionError(null);
        await loadInbox();
        setActiveQueueItem(null);
        return true;
      } catch (err) {
        setQueueActionError((prev) => ({
          type: action,
          itemId: group.anchorId,
          message: translateErr(err),
          code: getErrorCode(err),
          attempt:
            prev && prev.type === action && prev.itemId === group.anchorId ? prev.attempt + 1 : 1,
        }));
        if (getErrorCode(err) === 'cms_translations_changed') {
          setCmsDetails((prev) => ids.reduce((next, id) => clearKey(next, id), prev));
          void loadInbox();
        }
        return false;
      } finally {
        ids.forEach(endPending);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  const approveCmsGroup = useCallback(
    (group: CmsGroupAction) => decideCmsGroup(group, 'approve'),
    [decideCmsGroup],
  );

  const dismissCmsGroup = useCallback(
    (group: CmsGroupAction) => decideCmsGroup(group, 'dismiss'),
    [decideCmsGroup],
  );

  const scheduleCmsGroup = useCallback(
    async (group: CmsGroupAction, scheduledAt: string) => {
      const ids = group.members.map((member) => member.id);
      ids.forEach(beginPending);
      try {
        await api(`/v1/cms/drafts/groups/${group.groupId}/schedule`, {
          method: 'POST',
          body: JSON.stringify({ expected: group.members, scheduledAt }),
        });
        await loadInbox();
        setActiveQueueItem(null);
      } catch (err) {
        notify.error(translateErr(err));
        if (getErrorCode(err) === 'cms_translations_changed') {
          setCmsDetails((prev) => ids.reduce((next, id) => clearKey(next, id), prev));
          void loadInbox();
        }
        throw err;
      } finally {
        ids.forEach(endPending);
      }
    },
    [loadInbox, translateErr, beginPending, endPending],
  );

  return {
    items,
    itemsTotal,
    queue,
    waitingTotal: review.waitingTotal,
    waitingHasMore: review.waitingHasMore,
    scheduledTotal: review.scheduledTotal,
    scheduledHasMore: review.scheduledHasMore,
    loadingMore: limit !== review.limit,
    loadMore,
    isPending,
    loadError,
    hasLoadedOnce,
    retrying,
    retryLoad,
    activeQueueItem,
    setActiveQueueItem,
    activeScheduledItem,
    setActiveScheduledItem,
    cancelTarget,
    setCancelTarget,
    cmsDetails,
    outreachDetails,
    broadcastDetails,
    reloadBroadcastDetail,
    sendBroadcastTest,
    cmsPreviewLinks,
    reloadCmsPreviewLink,
    queueDetailErrors,
    reloadQueueDetail,
    queueActionError,
    clearQueueActionError,
    approveQueue,
    publishQueue,
    scheduled,
    cancelScheduledSend,
    cancelScheduledPublish,
    cancelScheduledBroadcast,
    saveQueue,
    saveSocialDraft,
    saveCmsDraft,
    uploadCmsAsset,
    dismissQueue,
    scheduleQueue,
    focusCmsEntries,
    approveCmsGroup,
    dismissCmsGroup,
    scheduleCmsGroup,
  };
}
