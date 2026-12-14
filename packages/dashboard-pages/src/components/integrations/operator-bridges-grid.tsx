'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@getmunin/ui';
import { api } from '../../api';
import { notify } from '../../lib/notify';
import { useTranslateError } from '../../i18n/translate-error';
import { useConfirm } from '../confirm-dialog';
import { SettingsCards, SettingsRowAction, SettingsSection } from '../settings/scaffold';
import {
  IntegrationLoadError,
  IntegrationMoreActions,
  IntegrationCard,
  IntegrationCardsSkeleton,
  IntegrationStatusPill,
} from './integration-card';
import { NativeSelect } from '../native-select';
import { dialogLabelClass } from '../../lib/dialog-style';
import { TeamsBridgeCard, type TeamsStatusDto } from './teams-bridge-card';
import { PurposeChannelRows, purposeLabelKey, type ExtraPurpose } from './route-purposes';
import { duplicatePurpose, initialPurposeChannels, routingChanges } from './route-purposes-plan';

const SLACK_EXTRA_PURPOSES: readonly ExtraPurpose[] = ['escalations', 'approvals', 'content'];

interface SlackRouteDto {
  id: string;
  slackChannelId: string;
  slackChannelName: string | null;
  purpose: string;
  convChannelId?: string | null;
  mention: string | null;
  sharedChannel: boolean;
}

interface SlackStatusDto {
  appConfigured: boolean;
  connected: boolean;
  integration: { teamId: string; teamName: string | null; routes: SlackRouteDto[] } | null;
  deliveries: { pending: number; failedLastDay: number };
}

interface SlackChannelOption {
  id: string;
  name: string | null;
  isMember: boolean;
}

export function OperatorBridgesSection() {
  const t = useTranslations('integrations.slack');
  const tc = useTranslations('integrations.catalog');
  const tb = useTranslations('integrations.operatorBridges');
  const tConn = useTranslations('integrations.connectors');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();

  const [status, setStatus] = useState<SlackStatusDto | null>(null);
  const [teamsStatus, setTeamsStatus] = useState<TeamsStatusDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [teamsLoadError, setTeamsLoadError] = useState<string | null>(null);
  const [configuring, setConfiguring] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setStatus(await api<SlackStatusDto>('/v1/slack'));
      setLoadError(null);
    } catch (err) {
      setLoadError(translate(err));
    }
  }, [translate]);

  const refreshTeams = useCallback(async () => {
    try {
      setTeamsStatus(await api<TeamsStatusDto>('/v1/teams'));
      setTeamsLoadError(null);
    } catch (err) {
      setTeamsLoadError(translate(err));
    }
  }, [translate]);

  useEffect(() => {
    void refresh();
    void refreshTeams();
  }, [refresh, refreshTeams]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get('slack');
    if (!outcome) return;
    if (outcome === 'connected') notify.success(t('outcome.connected'));
    else if (outcome === 'denied') notify.error(t('outcome.denied'));
    else if (outcome === 'signin_required') notify.error(t('outcome.signin_required'));
    else if (outcome === 'forbidden') notify.error(t('outcome.forbidden'));
    else if (outcome === 'expired') notify.error(t('outcome.expired'));
    else notify.error(t('outcome.error'));
    params.delete('slack');
    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}`,
    );
  }, [t]);

  function connect() {
    setBusy(true);
    void (async () => {
      try {
        const res = await api<{ url: string }>('/v1/slack/install-url');
        window.location.assign(res.url);
      } catch (err) {
        notify.error(translate(err));
        setBusy(false);
      }
    })();
  }

  async function sendTest() {
    setBusy(true);
    try {
      await api('/v1/slack/test', { method: 'POST' });
      notify.success(t('testSent'));
    } catch (err) {
      notify.error(translate(err));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    const ok = await confirm({
      title: t('disconnect'),
      message: t('disconnectConfirm'),
      confirmLabel: t('disconnect'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api('/v1/slack', { method: 'DELETE' });
      await refresh();
    } catch (err) {
      notify.error(translate(err));
    } finally {
      setBusy(false);
    }
  }

  const connectedCount = (status?.connected ? 1 : 0) + (teamsStatus?.connected ? 1 : 0);
  const meta = connectedCount > 0 ? tConn('connectedCount', { count: connectedCount }) : undefined;

  if ((!status && !loadError) || (!teamsStatus && !teamsLoadError)) {
    return (
      <SettingsSection title={tb('title')} description={tb('subtitle')}>
        <SettingsCards>
          <IntegrationCardsSkeleton count={2} />
        </SettingsCards>
      </SettingsSection>
    );
  }

  const workspace = status?.integration?.teamName ?? status?.integration?.teamId ?? '';
  const hasDefaultRoute = status?.integration?.routes.some((r) => r.purpose === 'default') ?? false;

  return (
    <SettingsSection title={tb('title')} description={tb('subtitle')} meta={meta}>
      <SettingsCards>
        {!status ? (
          <IntegrationLoadError message={loadError} />
        ) : (
          <IntegrationCard
            vendor="slack"
            name="Slack"
            instance={status.connected ? workspace : undefined}
            description={tc('description.slack')}
            facts={[
              status.appConfigured && status.connected && tConn('statusActive'),
              !status.appConfigured && t('notConfiguredHint'),
            ]}
            badge={
              !status.appConfigured ? (
                <IntegrationStatusPill tone="neutral" label={t('notConfiguredShort')} />
              ) : undefined
            }
            action={
              !status.appConfigured ? undefined : !status.connected ? (
                <SettingsRowAction onClick={connect} disabled={busy}>
                  {tConn('connect')}
                </SettingsRowAction>
              ) : (
                <>
                  <SettingsRowAction onClick={() => setConfiguring(true)}>
                    {t('configure')}
                  </SettingsRowAction>
                  <IntegrationMoreActions
                    title={workspace ? `Slack · ${workspace}` : 'Slack'}
                    description={tc('description.slack')}
                    disabled={busy}
                    actions={[
                      {
                        key: 'test',
                        label: t('sendTest'),
                        disabled: busy || !hasDefaultRoute,
                        onSelect: () => void sendTest(),
                      },
                      {
                        key: 'disconnect',
                        label: t('disconnect'),
                        destructive: true,
                        disabled: busy,
                        onSelect: () => void disconnect(),
                      },
                    ]}
                  />
                </>
              )
            }
          />
        )}
        {!teamsStatus ? (
          <IntegrationLoadError message={teamsLoadError} />
        ) : (
          <TeamsBridgeCard status={teamsStatus} onChanged={() => void refreshTeams()} />
        )}
      </SettingsCards>

      {configuring && status && (
        <SlackConfigureDialog
          status={status}
          onClose={() => setConfiguring(false)}
          onChanged={() => void refresh()}
        />
      )}
    </SettingsSection>
  );
}

function SlackConfigureDialog({
  status,
  onClose,
  onChanged,
}: {
  status: SlackStatusDto;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('integrations.slack');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const tRouting = useTranslations('integrations.operatorBridges.routing');
  const routes = status.integration?.routes ?? [];
  const purposeRoutes = routes.map((r) => ({
    id: r.id,
    purpose: r.purpose,
    channelId: r.slackChannelId,
    convChannelId: r.convChannelId,
  }));
  const defaultRoute = routes.find((r) => r.purpose === 'default' && !r.convChannelId);
  const [channelId, setChannelId] = useState(defaultRoute?.slackChannelId ?? '');
  const [extra, setExtra] = useState<Record<string, string>>(() =>
    initialPurposeChannels(purposeRoutes, SLACK_EXTRA_PURPOSES),
  );
  const [channels, setChannels] = useState<SlackChannelOption[] | null>(null);
  const [channelsFailed, setChannelsFailed] = useState(false);
  const [botMissing, setBotMissing] = useState(false);
  const [sharedChannelId, setSharedChannelId] = useState(
    defaultRoute?.sharedChannel ? defaultRoute.slackChannelId : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await api<{ channels: SlackChannelOption[] }>('/v1/slack/channels');
        if (!cancelled) setChannels(res.channels.filter((c) => c.isMember));
      } catch {
        if (!cancelled) setChannelsFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(translate(err));
    } finally {
      setBusy(false);
    }
  }

  function saveRouting() {
    const next = { default: channelId.trim(), ...extra };
    const duplicate = duplicatePurpose(next, ['default', ...SLACK_EXTRA_PURPOSES]);
    const duplicateLabel = duplicate ? purposeLabelKey(duplicate) : null;
    if (duplicateLabel) {
      setError(tRouting('duplicateChannel', { purpose: tRouting(duplicateLabel) }));
      return;
    }
    void run(async () => {
      let botInEveryChannel = true;
      let shared = false;
      for (const change of routingChanges(purposeRoutes, next)) {
        if (change.kind === 'remove') {
          await api(`/v1/slack/routing/${change.routeId}`, { method: 'DELETE' });
          continue;
        }
        const existing = routes.find((r) => r.purpose === change.purpose && !r.convChannelId);
        const route = await api<SlackRouteDto & { botInChannel: boolean }>('/v1/slack/routing', {
          method: 'PUT',
          body: JSON.stringify({
            slackChannelId: change.channelId,
            ...(change.purpose === 'default' ? {} : { purpose: change.purpose }),
            ...(existing?.mention ? { mention: existing.mention } : {}),
          }),
        });
        if (!route.botInChannel) botInEveryChannel = false;
        if (change.purpose === 'default') {
          shared = route.sharedChannel;
          setSharedChannelId(route.sharedChannel ? route.slackChannelId : null);
        }
      }
      onChanged();
      if (botInEveryChannel) {
        if (shared) notify.info(t('sharedChannel'));
        onClose();
        return;
      }
      setBotMissing(true);
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('configure')}</DialogTitle>
          <DialogDescription>
            {t('connectedTo', { workspace: status.integration?.teamName ?? status.integration?.teamId ?? '' })}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className={dialogLabelClass} htmlFor="slackChannelId">{t('channelLabel')}</Label>
            {channelsFailed ? (
              <>
                <Input id="slackChannelId" value={channelId} onChange={(e) => setChannelId(e.target.value)} placeholder="C0123456789" />
                <p className="text-[13px] text-ink-mute">{t('channelsLoadFailed')}</p>
                <p className="text-[13px] text-ink-mute">{t('channelHint')}</p>
              </>
            ) : channels !== null && channels.length === 0 && !channelId ? (
              <p className="text-[14.5px] text-ink-mute">{t('channelsNoneInvited')}</p>
            ) : (
              <>
                <NativeSelect
                  id="slackChannelId"
                  value={channels === null ? '' : channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  disabled={channels === null}
                >
                  <option value="" disabled>
                    {channels === null ? t('channelsLoading') : t('channelSelectPlaceholder')}
                  </option>
                  {channelId && channels !== null && !channels.some((c) => c.id === channelId) && (
                    <option value={channelId}>
                      #{defaultRoute?.slackChannelName ?? channelId}
                    </option>
                  )}
                  {(channels ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      #{c.name ?? c.id}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-[13px] text-ink-mute">{t('channelListHint')}</p>
              </>
            )}
          </div>
          {channels !== null && !channelsFailed && channels.length > 0 && (
            <PurposeChannelRows
              idPrefix="slackRoute"
              purposes={SLACK_EXTRA_PURPOSES}
              values={extra}
              options={channels.map((c) => ({ id: c.id, label: `#${c.name ?? c.id}` }))}
              disabled={busy}
              onChange={(purpose, value) => setExtra((prev) => ({ ...prev, [purpose]: value }))}
            />
          )}
          {sharedChannelId !== null && sharedChannelId === channelId.trim() && (
            <p className="text-[14.5px] text-warning">{t('sharedChannel')}</p>
          )}
          {botMissing && <p className="text-[14.5px] text-warning">{t('inviteBot')}</p>}
          {status.deliveries.failedLastDay > 0 && (
            <p className="text-[14.5px] text-warning">{t('failedDeliveries', { count: status.deliveries.failedLastDay })}</p>
          )}
          {error && <p className="text-[14.5px] text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {tCommon('cancel')}
          </Button>
          <Button type="button" onClick={saveRouting} disabled={busy || channelId.trim().length === 0}>
            {busy ? tCommon('saving') : t('saveRouting')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
