'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';
import {
  Button,
  Pill,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTrigger,
  cn,
} from '@getmunin/ui';
import { JourneySpecSchema, journeyNodeEdges } from '@getmunin/types';
import { api } from '../api';
import { ConsoleHero } from '../components/console-hero';
import { Link, useRouter } from '../i18n-navigation';
import { ContactLink } from '../components/contacts/contact-link';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { Skeleton } from '../components/skeleton';
import { EmptyCallout } from '../components/empty-callout';
import { ConsoleEmptyText } from '../components/console-empty';
import { StatTile, StatTileGrid } from '../components/stat-tile';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { useRelative } from '../lib/use-relative';
import { graphCounts, orderReportSteps } from '../lib/journey-step-order';
import { JourneyGraph, useJourneyLabels } from '../components/journeys/journey-graph';
import { capitalize, humanize } from '../components/journeys/journey-labels';
import { PublishDialog } from '../components/journeys/publish-dialog';
import { TemplateChangesDialog } from '../components/journeys/template-changes-dialog';
import { DraftEditor } from '../components/journeys/draft-editor';
import type { DraftEdit } from '../components/journeys/draft-edit';
import { useConfirm } from '../components/confirm-dialog';
import type {
  EnrollmentDto,
  JourneyDetailDto,
  JourneyDto,
  JourneyReportDto,
  JourneyStatus,
  JourneyValidation,
  JourneyVersionDto,
  JourneyVersionSummaryDto,
  AgentNodeStatsDto,
  JourneyApprovalDto,
  NodeReviewStatsDto,
  TemplateChangesDto,
  TraceDto,
} from '../components/journeys/journey-types';
import { useDocumentTitleDetail } from '../components/document-title';

export function JourneysPage({
  selectedId,
  publishVersion,
  reviewTemplates,
}: {
  selectedId?: string;
  publishVersion?: number;
  reviewTemplates?: boolean;
}) {
  return selectedId ? (
    <JourneyDetail id={selectedId} publishVersion={publishVersion} reviewTemplates={reviewTemplates} />
  ) : (
    <JourneyList />
  );
}

function JourneyList() {
  const t = useTranslations('dashboard.journeys');
  const router = useRouter();
  const relative = useRelative();
  const [items, setItems] = useState<JourneyDto[] | null>(null);
  const load = useCallback(async () => {
    const res = await api<{ items: JourneyDto[] }>('/v1/journeys');
    setItems(res.items);
  }, []);
  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();
  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  if (loadError && !hasLoadedOnce) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed {...buildLoadFailedProps('journeys', loadError, () => void retry(), retrying)} />
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      <ConsoleHero eyebrow={t('eyebrow')} title={t.rich('title', { em: (c) => <em>{c}</em> })} lede={t('subtitle')} />
      <section className="flex-1 space-y-4 px-5 pb-10 pt-1 md:px-8">
        <div className="-mx-5 overflow-x-auto px-2 md:-mx-3 md:px-0">
          <table className="w-full">
            <thead>
              <tr className="border-b-[1px] border-rule-soft text-left dark:border-rule-on-dark">
                <Th className="pl-3">{t('table.name')}</Th>
                <Th>{t('table.status')}</Th>
                <Th className="hidden md:table-cell">{t('table.versions')}</Th>
                <Th className="pr-3">{t('table.updated')}</Th>
              </tr>
            </thead>
            <tbody aria-busy={items === null}>
              {items === null && <JourneyRowsSkeleton />}
              {items !== null && items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-5 pl-3">
                    <ConsoleEmptyText title={t('emptyTitle')} body={t('emptyBody')} />
                  </td>
                </tr>
              ) : null}
              {items?.map((j) => (
                <tr
                  key={j.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('a')) return;
                    if (window.getSelection()?.toString()) return;
                    router.push(`/dashboard/journeys/${j.id}`);
                  }}
                  className="group/row cursor-pointer border-b-[1px] border-rule-soft transition-colors duration-fast ease-munin hover:bg-paper-deep dark:border-rule-on-dark dark:hover:bg-secondary"
                >
                  <td className="py-4 pl-3 pr-4">
                    <Link
                      href={`/dashboard/journeys/${j.id}`}
                      className="text-base font-medium text-ink decoration-ink-mute/60 underline-offset-4 group-hover/row:underline dark:text-foreground"
                    >
                      {j.name}
                    </Link>
                    {j.description && <div className="mt-0.5 text-[14.5px] leading-[1.5] text-ink-mute">{j.description}</div>}
                  </td>
                  <td className="py-4 pr-4">
                    <StatusPill status={j.status} />
                  </td>
                  <td className="hidden whitespace-nowrap py-4 pr-4 text-[13px] tabular-nums text-ink-mute md:table-cell">
                    {j.liveVersion ? heroVersionLabel(t, j.liveVersion, j.draftVersion) : j.draftVersion ? `v${j.draftVersion}` : '—'}
                  </td>
                  <td className="whitespace-nowrap py-4 pr-3 text-[13px] text-ink-mute">
                    {relative(j.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function JourneyDetail({
  id,
  publishVersion,
  reviewTemplates,
}: {
  id: string;
  publishVersion?: number;
  reviewTemplates?: boolean;
}) {
  const t = useTranslations('dashboard.journeys');
  const translate = useTranslateError();
  const [journey, setJourney] = useState<JourneyDetailDto | null>(null);
  useDocumentTitleDetail(journey?.name);
  const [versions, setVersions] = useState<JourneyVersionSummaryDto[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentDto[]>([]);
  const [report, setReport] = useState<JourneyReportDto | null>(null);
  const [reviewStats, setReviewStats] = useState<NodeReviewStatsDto[]>([]);
  const [agentStats, setAgentStats] = useState<AgentNodeStatsDto[]>([]);
  const [approvals, setApprovals] = useState<JourneyApprovalDto[]>([]);
  const [templateChanges, setTemplateChanges] = useState<TemplateChangesDto | null>(null);
  const [reviewingTemplates, setReviewingTemplates] = useState(reviewTemplates ?? false);
  const [graphOf, setGraphOf] = useState<'live' | 'draft'>('live');
  const [publishing, setPublishing] = useState<number | null>(publishVersion ?? null);
  const [traceId, setTraceId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState('graph');
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const [detail, versionList, people, results, stats, agents, pendingApprovals, changedTemplates] = await Promise.all([
      api<JourneyDetailDto>(`/v1/journeys/${id}`),
      api<{ items: JourneyVersionSummaryDto[] }>(`/v1/journeys/${id}/versions`),
      api<{ items: EnrollmentDto[] }>(`/v1/journeys/${id}/enrollments?limit=100`),
      api<JourneyReportDto>(`/v1/journeys/${id}/report`),
      api<{ items: NodeReviewStatsDto[] }>(`/v1/journeys/${id}/review-stats`),
      api<{ items: AgentNodeStatsDto[] }>(`/v1/journeys/${id}/agent-stats`),
      api<{ items: JourneyApprovalDto[] }>(`/v1/journey-approvals?status=pending&journeyId=${encodeURIComponent(id)}`),
      api<TemplateChangesDto>(`/v1/journeys/${id}/template-changes`),
    ]);
    setApprovals(pendingApprovals.items);
    setTemplateChanges(changedTemplates);
    setReviewStats(stats.items);
    setAgentStats(agents.items);
    setJourney(detail);
    setVersions(versionList.items);
    setEnrollments(people.items);
    setReport(results);
    setGraphOf(detail.live ? 'live' : 'draft');
  }, [id]);
  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();
  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  function editDraft(change: DraftEdit, ifSpecHash: string): Promise<JourneyVersionDto> {
    const base = `/v1/journeys/${id}/draft/nodes`;
    if (change.kind === 'updateNode') {
      return api<JourneyVersionDto>(`${base}/${encodeURIComponent(change.node.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ node: change.node, ifSpecHash }),
      });
    }
    if (change.kind === 'addNode') {
      return api<JourneyVersionDto>(base, {
        method: 'POST',
        body: JSON.stringify({ node: change.node, after: change.after, ifSpecHash }),
      });
    }
    return api<JourneyVersionDto>(
      `${base}/${encodeURIComponent(change.nodeId)}?ifSpecHash=${encodeURIComponent(ifSpecHash)}`,
      { method: 'DELETE' },
    );
  }

  function validateVersion(versionNumber: number): Promise<JourneyValidation> {
    return api<JourneyValidation>(`/v1/journeys/${id}/versions/${versionNumber}/validate`, { method: 'POST' });
  }

  async function lifecycle(action: 'pause' | 'resume') {
    setBusy(true);
    try {
      await api(`/v1/journeys/${id}/${action}`, { method: 'POST' });
      notify.success(t(action === 'pause' ? 'paused' : 'resumed'));
      await load();
    } catch (err) {
      notify.error(translate(err) || t('actionFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function decide(approvalId: string, decision: 'approve' | 'reject') {
    setBusy(true);
    try {
      await api(`/v1/journey-approvals/${approvalId}/decide`, { method: 'POST', body: JSON.stringify({ decision }) });
      notify.success(t(decision === 'approve' ? 'approvalApproved' : 'approvalRejected'));
      await load();
    } catch (err) {
      notify.error(translate(err) || t('actionFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function moveRuns(toVersion: number) {
    setBusy(true);
    try {
      const preview = await api<{ fingerprint: string; movable: number; skipped: unknown[] }>(
        `/v1/journeys/${id}/move-enrollments`,
        { method: 'POST', body: JSON.stringify({ toVersion }) },
      );
      if (preview.movable === 0) {
        notify.success(t('moveNothing'));
        return;
      }
      const ok = await confirm({
        title: t('moveTitle', { version: toVersion }),
        message: t('moveBody', { count: preview.movable, skipped: preview.skipped.length }),
        confirmLabel: t('moveConfirm'),
        cancelLabel: t('moveCancel'),
      });
      if (!ok) return;
      await api(`/v1/journeys/${id}/move-enrollments`, {
        method: 'POST',
        body: JSON.stringify({ toVersion, fingerprint: preview.fingerprint }),
      });
      notify.success(t('moved', { count: preview.movable, version: toVersion }));
      await load();
    } catch (err) {
      notify.error(translate(err) || t('actionFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function resumeNode(nodeId: string) {
    setBusy(true);
    try {
      await api(`/v1/journeys/${id}/nodes/${encodeURIComponent(nodeId)}/resume`, { method: 'POST' });
      notify.success(t('nodeResumed', { node: nodeId }));
      await load();
    } catch (err) {
      notify.error(translate(err) || t('actionFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12 md:px-10">
        <LoadFailed {...buildLoadFailedProps('journeys', loadError, () => void retry(), retrying)} />
      </div>
    );
  }
  if (!journey) return <JourneyDetailSkeleton />;

  const shown = graphOf === 'live' ? journey.live : journey.draft;
  const counts = report && journey.live ? graphCounts(journey.live.spec, report.nodes) : undefined;
  const editable = journey.status !== 'archived' ? (journey.draft ?? journey.live) : null;

  return (
    <div className="flex min-h-full flex-col">
      <ConsoleHero
        eyebrow={<BackToJourneys label={t('back')} />}
        title={journey.name}
        lede={
          <>
            {journey.description ?? t('detailSubtitle')}
            <span className="mt-3 flex flex-wrap items-center gap-2.5">
              <StatusPill status={journey.status} />
              <span className="font-mono text-[13px] text-ink-mute">
                {heroVersionLabel(t, journey.liveVersion, journey.draftVersion)}
              </span>
            </span>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            {editable && (
              <Button
                size="sm"
                variant={editing ? 'secondary' : 'outline'}
                onClick={() => {
                  if (editing) void load();
                  else setTab('graph');
                  setEditing(!editing);
                }}
              >
                {t(editing ? 'doneEditing' : 'editDraft')}
              </Button>
            )}
            {journey.status === 'live' && (
              <Button variant="outline" size="sm" pending={busy} onClick={() => void lifecycle('pause')}>
                {t('pause')}
              </Button>
            )}
            {journey.status === 'paused' && (
              <Button variant="outline" size="sm" pending={busy} onClick={() => void lifecycle('resume')}>
                {t('resume')}
              </Button>
            )}
            {journey.draft && journey.status !== 'archived' && (
              <Button variant="accent" size="sm" onClick={() => setPublishing(journey.draft!.number)}>
                {t('reviewPublish', { version: journey.draft.number })}
              </Button>
            )}
          </div>
        }
      />
      <div className="flex-1 px-5 pb-10 pt-1 md:px-8">

      {approvals.map((approval) => (
        <div
          key={approval.id}
          className="mb-4 flex flex-wrap items-center gap-3 rounded-card border-[1px] border-rule-soft px-4 py-3 text-sm dark:border-rule-on-dark"
        >
          <Pill tone="review">{t('approvalPending')}</Pill>
          <div className="min-w-0 flex-1">
            <p className="text-ink dark:text-foreground">
              {approval.title} ·{' '}
              <ContactLink contactId={approval.contactId}>{approval.contactName ?? approval.contactId ?? '—'}</ContactLink>
            </p>
            {approval.instructions && <p className="text-[13px] text-ink-mute">{approval.instructions}</p>}
          </div>
          <Button variant="outline" size="sm" pending={busy} onClick={() => void decide(approval.id, 'reject')}>
            {t('reject')}
          </Button>
          <Button variant="accent" size="sm" pending={busy} onClick={() => void decide(approval.id, 'approve')}>
            {t('approve')}
          </Button>
        </div>
      ))}

      {templateChanges && templateChanges.changes.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-card border-[1px] border-rule-soft px-4 py-3 text-sm dark:border-rule-on-dark">
          <Pill tone="review">{t('templateChanges.pill')}</Pill>
          <span className="min-w-0 flex-1 text-ink dark:text-foreground">
            {t('templateChanges.banner', {
              nodes: [...new Set(templateChanges.changes.map((c) => c.nodeId))].join(', '),
              count: templateChanges.heldMessages,
            })}
          </span>
          <Button variant="outline" size="sm" onClick={() => setReviewingTemplates(true)}>
            {t('templateChanges.review')}
          </Button>
        </div>
      )}

      {Object.entries(journey.pausedNodes ?? {}).map(([nodeId, info]) => (
        <div
          key={nodeId}
          className="mb-4 flex flex-wrap items-center gap-3 rounded-card border-[1px] border-rule-soft px-4 py-3 text-sm dark:border-rule-on-dark"
        >
          <Pill tone="review">{t('nodePaused')}</Pill>
          <span className="text-ink dark:text-foreground">
            {info.reason === 'guardrail' && info.metric
              ? t('nodePausedGuardrail', { node: nodeId, metric: t(`guardrail.${info.metric}`), rate: info.rate ?? 0 })
              : t('nodePausedManual', { node: nodeId })}
          </span>
          <Button className="ml-auto" variant="outline" size="sm" pending={busy} onClick={() => void resumeNode(nodeId)}>
            {t('resumeNode')}
          </Button>
        </div>
      ))}

      <Tabs value={tab} onValueChange={(next) => setTab(String(next))}>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b-[1px] border-rule-soft dark:border-rule-on-dark">
          <TabsList className="-mb-px gap-5 border-b-0">
            <TabsTrigger value="graph" className="px-0">{t('tabs.graph')}</TabsTrigger>
            <TabsTrigger value="people" className="px-0">{t('tabs.people')}</TabsTrigger>
            <TabsTrigger value="report" className="px-0">{t('tabs.report')}</TabsTrigger>
            <TabsTrigger value="versions" className="px-0">{t('tabs.versions')}</TabsTrigger>
          </TabsList>
          <div
            aria-hidden={tab !== 'graph'}
            className={cn('flex flex-wrap items-center gap-2 pb-2', tab !== 'graph' && 'invisible')}
          >
              {!editing && journey.live && journey.draft && (
                <>
                  {(['live', 'draft'] as const).map((which) => (
                    <Button
                      key={which}
                      size="sm"
                      variant={graphOf === which ? 'secondary' : 'ghost'}
                      onClick={() => setGraphOf(which)}
                    >
                      {t(which === 'live' ? 'showLive' : 'showDraft', {
                        version: which === 'live' ? journey.live!.number : journey.draft!.number,
                      })}
                    </Button>
                  ))}
                </>
              )}
          </div>
        </div>

        <TabsPanel value="graph">
          {editing && editable ? (
            <DraftEditor
              version={editable}
              edit={editDraft}
              validate={validateVersion}
              onStale={() => void load()}
            />
          ) : (
          <>
          {shown ? (
            <JourneyGraph
              spec={shown.spec}
              counts={graphOf === 'live' ? counts : undefined}
              emptyLabel={t('graphInvalid')}
            />
          ) : (
            <EmptyCallout title={t('noVersionTitle')} body={t('noVersionBody')} />
          )}
          {shown?.validation && !shown.validation.valid && (
            <ul className="mt-3 list-disc space-y-0.5 pl-5 text-[13px] text-destructive">
              {shown.validation.errors.map((e, i) => (
                <li key={`${e.code}-${i}`}>
                  {e.nodeId && <code>{e.nodeId}</code>} {e.message}
                </li>
              ))}
            </ul>
          )}
          </>
          )}
        </TabsPanel>

        <TabsPanel value="people">
          {enrollments.length === 0 ? (
            <EmptyCallout title={t('people.emptyTitle')} body={t('people.emptyBody')} />
          ) : (
            <EnrollmentTable enrollments={enrollments} onOpen={setTraceId} />
          )}
        </TabsPanel>

        <TabsPanel value="report">{report && <ReportView report={report} reviewStats={reviewStats} agentStats={agentStats} spec={(journey.live ?? journey.draft)?.spec} />}</TabsPanel>

        <TabsPanel value="versions">
          <VersionList
            versions={versions}
            liveVersion={journey.liveVersion}
            onPublish={(n) => setPublishing(n)}
            onMove={(n) => void moveRuns(n)}
          />
        </TabsPanel>
      </Tabs>

      {publishing !== null && (
        <PublishDialog
          journeyId={id}
          version={publishing}
          open
          onClose={() => setPublishing(null)}
          onPublished={() => {
            setPublishing(null);
            void load();
          }}
        />
      )}
      {templateChanges && templateChanges.changes.length > 0 && (
        <TemplateChangesDialog
          journeyId={id}
          changes={templateChanges}
          nodes={previewNodes(journey.live?.spec)}
          open={reviewingTemplates}
          onClose={() => setReviewingTemplates(false)}
          onApproved={() => {
            setReviewingTemplates(false);
            void load();
          }}
        />
      )}
      <TraceSheet enrollmentId={traceId} onClose={() => setTraceId(null)} />
      </div>
    </div>
  );
}

function EnrollmentTable({ enrollments, onOpen }: { enrollments: EnrollmentDto[]; onOpen: (id: string) => void }) {
  const t = useTranslations('dashboard.journeys.people');
  const labels = useRunLabels();
  const byCompany = enrollments.some((e) => e.companyId && !e.contactId);
  const relative = useRelative();
  return (
    <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <table className="w-full">
        <thead>
          <tr className="border-b-[1px] border-rule-soft text-left dark:border-rule-on-dark">
            <Th>{t(byCompany ? 'company' : 'person')}</Th>
            <Th>{t('state')}</Th>
            <Th>{t('where')}</Th>
            <Th>{t('entered')}</Th>
          </tr>
        </thead>
        <tbody>
          {enrollments.map((e) => (
            <tr
              key={e.id}
              className="cursor-pointer border-b-[1px] border-rule-soft hover:bg-paper-deep/50 dark:border-rule-on-dark"
              onClick={() => onOpen(e.id)}
            >
              <td className="py-3 pr-4 text-base font-medium text-ink dark:text-foreground">
                <ContactLink contactId={e.contactId}>
                  {e.contactName ?? e.contactEmail ?? e.companyName ?? e.contactId ?? e.companyId ?? e.endUserId}
                </ContactLink>
                {e.holdout && <span className="ml-2 text-ink-mute">{t('holdout')}</span>}
              </td>
              <td className="py-3 pr-4 text-[14.5px] text-ink-mute">{capitalize(labels.state(e.state))}</td>
              <td className="py-3 pr-4 text-[14.5px] text-ink-mute">
                {e.exitReason
                  ? capitalize(labels.reason(e.exitReason))
                  : e.currentNode
                    ? capitalize(humanize(e.currentNode))
                    : '—'}
              </td>
              <td className="whitespace-nowrap py-3 pr-4 text-[13px] text-ink-mute">
                {relative(e.enteredAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TraceSheet({ enrollmentId, onClose }: { enrollmentId: string | null; onClose: () => void }) {
  const t = useTranslations('dashboard.journeys.trace');
  const labels = useRunLabels();
  const format = useFormatter();
  const [trace, setTrace] = useState<TraceDto | null>(null);
  useEffect(() => {
    setTrace(null);
    if (!enrollmentId) return;
    let cancelled = false;
    void api<TraceDto>(`/v1/journeys/enrollments/${enrollmentId}/trace`).then((r) => {
      if (!cancelled) setTrace(r);
    });
    return () => {
      cancelled = true;
    };
  }, [enrollmentId]);
  return (
    <Sheet open={enrollmentId !== null} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <SheetContent side="right" className="w-full max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{t('title')}</SheetTitle>
        </SheetHeader>
        {!trace ? (
          <p className="p-4 text-[14.5px] text-ink-mute">{t('loading')}</p>
        ) : (
          <ol className="space-y-3 p-4">
            {trace.steps.map((s, i) => (
              <li key={`${s.nodeId}-${s.visit}-${i}`} className="border-l-2 border-rule-soft pl-3 dark:border-rule-on-dark">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[14.5px] font-medium text-ink dark:text-foreground">
                    {s.nodeId}
                    <span className="ml-2 text-ink-label">{s.nodeType}</span>
                  </span>
                  <span className="font-mono text-[13px] text-ink-mute">
                    {format.dateTime(new Date(s.startedAt), { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </div>
                <div className="mt-0.5 text-[14.5px] text-ink-mute">
                  {s.status}
                  {s.edgeTaken && ` → ${s.edgeTaken}`}
                  {s.reason && ` · ${s.reason}`}
                  {s.attempt > 1 && ` · ${t('attempt', { attempt: s.attempt })}`}
                  {s.agent && ` · ${t('agent', { status: s.agent.status, tokens: s.agent.totalTokens ?? '—' })}`}
                </div>
              </li>
            ))}
            {trace.openWaits.map((w, i) => (
              <li key={`wait-${i}`} className="rounded-input bg-paper-deep px-3 py-2 text-[14.5px] text-ink-mute dark:bg-card">
                {t('waiting', {
                  kind: w.kind,
                  until:
                    w.wakeAt || w.timeoutAt
                      ? format.dateTime(new Date((w.wakeAt ?? w.timeoutAt)!), { dateStyle: 'medium', timeStyle: 'short' })
                      : '—',
                  event: w.eventKey ?? '—',
                })}
              </li>
            ))}
            {trace.enrollment.lastError && (
              <li className="rounded-input bg-alert-bad px-3 py-2 text-[14.5px] text-alert-bad-ink">
                {t('lastError', { count: trace.enrollment.stepErrors ?? 1, error: trace.enrollment.lastError })}
              </li>
            )}
            {trace.enrollment.exitReason && (
              <li className="pl-3 text-[14.5px] text-ink dark:text-foreground">
                {t('ended', { reason: labels.reason(trace.enrollment.exitReason) })}
              </li>
            )}
          </ol>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ReportView({
  report,
  reviewStats,
  agentStats,
  spec,
}: {
  report: JourneyReportDto;
  reviewStats: NodeReviewStatsDto[];
  agentStats: AgentNodeStatsDto[];
  spec: unknown;
}) {
  const labels = useRunLabels();
  const t = useTranslations('dashboard.journeys.report');
  const format = useFormatter();
  const graph = useJourneyLabels();
  const parsed = JourneySpecSchema.safeParse(spec);
  const specNodes = new Map(parsed.success ? parsed.data.nodes.map((n) => [n.id, n]) : []);
  const hasGoal = parsed.success
    ? Boolean(parsed.data.goal) || parsed.data.nodes.some((n) => n.type === 'goal')
    : treatedHasConversions(report);
  const step = (id: string, kind?: string) => {
    const node = specNodes.get(id);
    const type = node?.type ?? kind;
    return {
      name: node ? graph.stepName(node) : capitalize(humanize(id)),
      kind: type ? capitalize(graph.labels.type(type)) : undefined,
    };
  };
  const statusName = (status: string) =>
    t.has(`msgStatus.${status}`) ? t(`msgStatus.${status}` as never) : humanize(status);
  const pct = (v: number | null) =>
    v === null
      ? '—'
      : format.number(v, { style: 'percent', maximumFractionDigits: 1 });
  const { treated, holdout, lift } = report.goal;
  const waiting = report.nodes.reduce((sum, n) => sum + n.waitingNow, 0);
  const steps = orderReportSteps(spec, report.nodes);
  const maxArrived = Math.max(1, ...steps.map((n) => n.arrived));
  const exits = Object.entries(report.enrollments.exitReasons).sort((a, b) => b[1] - a[1]);
  const maxExit = Math.max(1, ...exits.map(([, n]) => n));
  const integrityIssues = report.integrity.duplicateSends + report.integrity.enrollmentsWithoutTrace;
  const pathsOf = (edges: Record<string, number>, name: (key: string) => string = graph.edgeName) =>
    Object.entries(edges)
      .map(([edge, n]) => `${name(edge)} ${format.number(n)}`)
      .join(' · ');

  const hasHoldout = holdout.entered > 0;
  const endsHere = (nodeId: string, edge: string) => {
    const node = specNodes.get(nodeId);
    if (!node || node.type === 'exit') return false;
    const known = journeyNodeEdges(node).map((e) => e.label);
    if (known.includes(edge)) return false;
    return !(node.type === 'message' && known.includes('next'));
  };
  const stepPaths = (nodeId: string, edges: Record<string, number>) =>
    pathsOf(edges, (edge) => (endsHere(nodeId, edge) ? t('endedHere') : graph.edgeName(edge)));

  return (
    <div className="space-y-12">
      <StatTileGrid columns={hasHoldout ? 4 : 3}>
        <StatTile label={t('people')} value={String(report.enrollments.total)} note={t('waitingNow', { count: waiting })} />
        <StatTile
          label={t('goal')}
          value={hasGoal ? pct(treated.rate) : '—'}
          note={hasGoal ? t('converted', { converted: treated.converted, entered: treated.entered }) : t('noGoal')}
        />
        {hasHoldout ? (
          <>
            <StatTile
              label={t('holdout')}
              value={pct(holdout.rate)}
              note={t('converted', { converted: holdout.converted, entered: holdout.entered })}
            />
            <StatTile
              label={t('lift')}
              value={lift === null ? '—' : `${lift > 0 ? '+' : lift < 0 ? '−' : ''}${pct(Math.abs(lift))}`}
              valueTone={lift === null || lift === 0 ? 'neutral' : lift > 0 ? 'good' : 'bad'}
              note={lift === null ? t('liftNeedsHoldout') : t('liftNote')}
            />
          </>
        ) : (
          <StatTile label={t('lift')} value="—" note={t('noHoldoutLift')} />
        )}
      </StatTileGrid>

      <section>
        <ReportHead title={t('nodes')} />
        <ReportTable>
          <thead>
            <tr className="border-b-[1px] border-rule-soft text-left dark:border-rule-on-dark">
              <Th className="w-[34%]">{t('node')}</Th>
              <Th className="w-[26%]">{t('arrived')}</Th>
              <Th className="w-24 text-right">{t('waiting')}</Th>
              <Th className="pl-6">{t('edges')}</Th>
            </tr>
          </thead>
          <tbody>
            {steps.map((n) => {
              const paths = [stepPaths(n.nodeId, n.edges), report.messages[n.nodeId] ? pathsOf(report.messages[n.nodeId]!, statusName) : '']
                .filter(Boolean)
                .join(' · ');
              return (
                <tr key={n.nodeId} className="border-b-[1px] border-rule-soft dark:border-rule-on-dark">
                  <StepCell {...step(n.nodeId, n.nodeType)} />
                  <td className="py-3.5 pr-4">
                    <CountBar value={n.arrived} max={maxArrived} />
                  </td>
                  <NumCell value={n.waitingNow} />
                  <td className="py-3.5 pl-6 pr-4 text-[13px] text-ink-mute">{paths || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </ReportTable>
      </section>

      {agentStats.length > 0 && (
        <section>
          <ReportHead title={t('agents')} range={t('range')} />
          <ReportTable>
            <thead>
              <tr className="border-b-[1px] border-rule-soft text-left dark:border-rule-on-dark">
                <Th className="w-[34%]">{t('node')}</Th>
                <Th className="w-24 text-right">{t('agentRuns')}</Th>
                <Th className="w-28 text-right">{t('fallbackRate')}</Th>
                <Th className="w-32 text-right">{t('avgTokens')}</Th>
                <Th className="pl-6">{t('agentOutcome')}</Th>
              </tr>
            </thead>
            <tbody>
              {agentStats.map((s) => (
                <tr key={s.nodeId} className="border-b-[1px] border-rule-soft dark:border-rule-on-dark">
                  <StepCell {...step(s.nodeId)} />
                  <NumCell value={s.runs} />
                  <NumCell value={pct(s.fallbackRate)} />
                  <NumCell value={s.avgTokens ?? '—'} />
                  <td className="py-3.5 pl-6 pr-4 text-[13px] text-ink-mute">
                    {s.review
                      ? t('draftOutcome', { edited: pct(s.review.editRate), rejected: pct(s.review.rejectionRate) })
                      : pathsOf(s.edges) || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
        </section>
      )}

      {reviewStats.length > 0 && (
        <section>
          <ReportHead title={t('reviews')} range={t('range')} />
          <ReportTable>
            <thead>
              <tr className="border-b-[1px] border-rule-soft text-left dark:border-rule-on-dark">
                <Th className="w-[34%]">{t('node')}</Th>
                <Th className="w-32 text-right">{t('unedited')}</Th>
                <Th className="w-24 text-right">{t('edited')}</Th>
                <Th className="w-28 text-right">{t('dismissed')}</Th>
                <Th className="w-28 text-right">{t('uneditedRate')}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {reviewStats.map((s) => (
                <tr key={s.nodeId} className="border-b-[1px] border-rule-soft dark:border-rule-on-dark">
                  <StepCell {...step(s.nodeId)} />
                  <NumCell value={s.approvedUnedited} />
                  <NumCell value={s.edited} />
                  <NumCell value={s.dismissed} />
                  <NumCell value={pct(s.uneditedRate)} />
                  <td className="py-3.5 pr-4 text-right">
                    {s.readyForAuto && <Pill tone="live">{t('readyForAuto')}</Pill>}
                  </td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
        </section>
      )}

      <div className="grid gap-12 md:grid-cols-2">
        <section>
          <ReportHead title={t('exits')} />
          {exits.length === 0 ? (
            <p className="text-sm text-ink-mute">{t('noExits')}</p>
          ) : (
            <dl className="border-t-[1px] border-rule-soft dark:border-rule-on-dark">
              {exits.map(([reason, n]) => (
                <div
                  key={reason}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-4 border-b-[1px] border-rule-soft py-3 dark:border-rule-on-dark"
                >
                  <dt className="truncate text-sm text-ink dark:text-foreground">{capitalize(labels.reason(reason))}</dt>
                  <dd>
                    <CountBar value={n} max={maxExit} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
        <section>
          <ReportHead title={t('integrity')} />
          {integrityIssues === 0 ? (
            <p className="flex items-center gap-2.5 border-b-[1px] border-t-[1px] border-b-rule-soft border-t-rule-soft py-3 text-sm text-ink-soft dark:border-rule-on-dark dark:text-foreground/80">
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />
              {t('integrityOk')}
            </p>
          ) : (
            <dl className="border-t-[1px] border-rule-soft dark:border-rule-on-dark">
              {(
                [
                  ['duplicateSends', report.integrity.duplicateSends],
                  ['untraced', report.integrity.enrollmentsWithoutTrace],
                ] as const
              ).map(([key, n]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-4 border-b-[1px] border-rule-soft py-3 dark:border-rule-on-dark"
                >
                  <dt className="text-sm text-ink dark:text-foreground">{t(key)}</dt>
                  <dd className={cn('font-mono text-sm', n > 0 ? 'text-destructive' : 'text-ink-mute')}>{n}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}

function ReportHead({ title, range }: { title: string; range?: string }) {
  return (
    <h3 className="mb-4 text-[22px] leading-tight tracking-title text-ink dark:text-foreground font-semibold">
      {title}
      {range && <span className="text-ink-mute"> · {range}</span>}
    </h3>
  );
}

function ReportTable({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <table className="w-full min-w-[640px] table-fixed text-sm">{children}</table>
    </div>
  );
}

function StepCell({ name, kind }: { name: string; kind?: string }) {
  return (
    <td className="py-3 pr-4">
      <span className="block truncate text-[14.5px] text-ink dark:text-foreground" title={name}>
        {name}
      </span>
      {kind && <span className="block truncate text-[13px] text-ink-mute">{kind}</span>}
    </td>
  );
}

function treatedHasConversions(report: JourneyReportDto): boolean {
  return report.goal.treated.converted > 0;
}

function NumCell({ value }: { value: ReactNode }) {
  return <td className="py-3.5 pr-4 text-right font-mono text-[13px] tabular-nums text-ink dark:text-foreground">{value}</td>;
}

function CountBar({ value, max }: { value: number; max: number }) {
  return (
    <span className="flex items-center gap-3">
      <span className="w-8 shrink-0 text-right font-mono text-[13px] tabular-nums text-ink dark:text-foreground">{value}</span>
      <span aria-hidden className="h-1.5 flex-1 bg-ink/10 dark:bg-foreground/10">
        <span
          className="block h-full bg-ink dark:bg-foreground"
          style={{ width: `${Math.round((value / max) * 100)}%` }}
        />
      </span>
    </span>
  );
}

function VersionList({
  versions,
  liveVersion,
  onPublish,
  onMove,
}: {
  versions: JourneyVersionSummaryDto[];
  liveVersion: number | null;
  onPublish: (n: number) => void;
  onMove: (n: number) => void;
}) {
  const t = useTranslations('dashboard.journeys.versions');
  const tStatus = useTranslations('dashboard.journeys.status');
  const format = useFormatter();
  return (
    <ol className="divide-y divide-rule-soft border-b border-rule-soft dark:divide-rule-on-dark dark:border-rule-on-dark">
      {versions.map((v) => {
        const isLive = v.number === liveVersion;
        const summary = (v.changeSummary ? uniqueLines(v.changeSummary) : []).map((line) =>
          line === 'Created' ? t('created') : line,
        );
        return (
          <li key={v.number} className="py-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-base font-medium text-ink dark:text-foreground">v{v.number}</span>
              {isLive && <Pill tone="live">{tStatus('live')}</Pill>}
              {v.publishedAt ? (
                <span className="text-[13px] text-ink-mute">
                  {t('published', { at: format.dateTime(new Date(v.publishedAt), { dateStyle: 'medium' }) })}
                </span>
              ) : v.publishRequestedAt ? (
                <Pill tone="review">{t('awaiting')}</Pill>
              ) : (
                <span className="text-[13px] text-ink-mute">{t('draft')}</span>
              )}
              {v.validation && !v.validation.valid && (
                <span className="text-[13px] text-destructive">{t('errors', { count: v.validation.errors.length })}</span>
              )}
              {!v.publishedAt && (
                <Button size="sm" variant="outline" className="ml-auto" onClick={() => onPublish(v.number)}>
                  {t('review')}
                </Button>
              )}
              {isLive && v.number > 1 && (
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => onMove(v.number)}>
                  {t('moveHere')}
                </Button>
              )}
            </div>
            {v.proposal?.hypothesis ? (
              <div className="mt-3 max-w-prose space-y-1.5">
                <p className="text-[13px] text-ink-label font-medium">{t('proposed')}</p>
                <p className="text-sm text-ink dark:text-foreground">{v.proposal.hypothesis}</p>
                {v.proposal.rationale && (
                  <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-mute">{v.proposal.rationale}</p>
                )}
              </div>
            ) : (
              summary.length > 0 && (
                <p className="mt-2 max-w-prose text-[13px] leading-relaxed text-ink-mute">{summary.join(' · ')}</p>
              )
            )}
          </li>
        );
      })}
    </ol>
  );
}

function uniqueLines(text: string): string[] {
  return [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))];
}

function useRunLabels() {
  const t = useTranslations('dashboard.journeys');
  return {
    state: (state: string) => (t.has(`runState.${state}`) ? t(`runState.${state}` as never) : state),
    reason: (reason: string) => (t.has(`exitReason.${reason}`) ? t(`exitReason.${reason}` as never) : reason),
  };
}

function BackToJourneys({ label }: { label: string }) {
  return (
    <Link
      href="/dashboard/journeys"
      className="group/back inline-flex items-center gap-2.5 text-[13px] text-ink-soft transition-colors duration-fast ease-munin hover:text-cobalt dark:text-foreground/80 dark:hover:text-cobalt-soft"
    >
      <ArrowLeft
        aria-hidden
        className="relative -top-px size-[15px] transition-transform duration-base ease-munin group-hover/back:-translate-x-0.5"
      />
      <span>{label}</span>
    </Link>
  );
}

function JourneyRowsSkeleton() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <tr key={i} aria-hidden className="border-b-[1px] border-rule-soft dark:border-rule-on-dark">
          <td className="py-4 pl-3 pr-4">
            <Skeleton className={cn('h-3.5', i % 2 === 0 ? 'w-48' : 'w-36')} />
            <Skeleton className={cn('mt-2 h-3', i % 2 === 0 ? 'w-64' : 'w-52')} />
          </td>
          <td className="py-4 pr-4">
            <Skeleton className="h-5 w-14" />
          </td>
          <td className="hidden py-4 pr-4 md:table-cell">
            <Skeleton className="h-3 w-20" />
          </td>
          <td className="py-4 pr-3">
            <Skeleton className="h-3 w-16" />
          </td>
        </tr>
      ))}
    </>
  );
}

function JourneyDetailSkeleton() {
  const t = useTranslations('common');
  const tJourneys = useTranslations('dashboard.journeys');
  return (
    <div role="status" aria-busy="true" className="flex min-h-full flex-col">
      <span className="sr-only">{t('loading')}</span>
      <header className="flex flex-col justify-between gap-6 px-5 pb-5 pt-8 md:flex-row md:items-end md:px-8">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="text-[13px] font-medium">
            <BackToJourneys label={tJourneys('back')} />
          </div>
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="mt-3 h-5 w-32" />
        </div>
        <Skeleton className="h-7 w-20 shrink-0" />
      </header>
      <div className="flex-1 px-5 pb-10 pt-1 md:px-8">
        <div aria-hidden className="flex gap-5 border-b-[1px] border-rule-soft py-3 dark:border-rule-on-dark">
          {[12, 14, 14, 16].map((w, i) => (
            <Skeleton key={i} className="h-2.5" style={{ width: `${w * 4}px` }} />
          ))}
        </div>
        <Skeleton className="mt-6 h-[420px] w-full" />
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: JourneyStatus }) {
  const t = useTranslations('dashboard.journeys.status');
  return (
    <Pill tone={status === 'live' ? 'live' : status === 'paused' ? 'warning' : 'draft'} pulse={status === 'live'}>
      {t(status)}
    </Pill>
  );
}

function heroVersionLabel(
  t: ReturnType<typeof useTranslations<'dashboard.journeys'>>,
  live: number | null,
  draft: number | null,
): string {
  const parts: string[] = [];
  if (live) parts.push(`v${live}`);
  if (draft) parts.push(t('draftVersion', { version: draft }));
  return parts.join(' · ');
}

function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th
      className={cn(
        'py-3.5 pr-4 text-[13px] font-medium text-ink-label',
        className,
      )}
    >
      {children}
    </th>
  );
}

function previewNodes(spec: Record<string, unknown> | undefined) {
  const nodes = Array.isArray(spec?.nodes) ? (spec.nodes as Record<string, unknown>[]) : [];
  return nodes.flatMap((node) => {
    const content = node.content as { subject?: unknown; body?: unknown; format?: unknown } | undefined;
    if (node.type !== 'message' || typeof node.id !== 'string' || typeof content?.body !== 'string') return [];
    return [
      {
        nodeId: node.id,
        subject: typeof content.subject === 'string' ? content.subject : null,
        body: content.body,
        format: content.format === 'mjml' ? ('mjml' as const) : ('markdown' as const),
      },
    ];
  });
}
