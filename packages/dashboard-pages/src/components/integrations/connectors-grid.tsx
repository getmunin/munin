'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@getmunin/ui';
import type { ThrellSetupDto } from '@getmunin/types';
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
  type IntegrationMoreAction,
  type IntegrationTone,
} from './integration-card';
import {
  ConnectConnectorDialog,
  type ConnectorAudience,
  type ConnectVendor,
  type CreatedConnection,
  type EditableConnection,
} from './connect-connector-dialog';
import { VendorFieldRow, type VendorField } from './vendor-field-row';
import { vendorPresentation } from './vendor-catalog';
import { ChooseToolsDialog } from './choose-tools-dialog';
import { ThrellCards } from './threll/threll-cards';

type Vendor = ConnectVendor;

interface Connection {
  id: string;
  vendor: string;
  domain: string;
  name: string;
  active: boolean;
  credentialState: 'active' | 'pending' | 'expired' | 'revoked';
  needsAuthorization: boolean;
  audience?: ConnectorAudience;
  lastTestError: string | null;
  settings?: { allowedTools?: string[]; threll?: { workerId: string; workerName: string } };
}

function supportsToolPicker(conn: Pick<Connection, 'domain' | 'credentialState'>): boolean {
  return conn.domain === 'mcp' && conn.credentialState === 'active';
}

function shortDetail(detail: string | undefined): string {
  const trimmed = (detail ?? '').trim();
  if (trimmed.length <= 120) return trimmed;
  return `${trimmed.slice(0, 117).trimEnd()}…`;
}

function exposesNoTools(conn: Connection): boolean {
  return supportsToolPicker(conn) && (conn.settings?.allowedTools?.length ?? 0) === 0;
}

export function DataConnectionsSection() {
  const t = useTranslations('integrations.connectors');
  const tc = useTranslations('integrations.catalog');
  const td = useTranslations('integrations.dataConnectors');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [threllSetups, setThrellSetups] = useState<ThrellSetupDto[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [connectVendor, setConnectVendor] = useState<Vendor | null>(null);
  const [enterFor, setEnterFor] = useState<Connection | null>(null);
  const [chooseToolsFor, setChooseToolsFor] = useState<Connection | null>(null);
  const [editConnection, setEditConnection] = useState<EditableConnection | null>(null);
  const [inSetupFlow, setInSetupFlow] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const vendorName = useCallback(
    (v: Vendor) => {
      const key = `name.${vendorPresentation(v.vendor, v.domain).descriptionKey}`;
      return tc.has(key) ? tc(key) : v.displayName;
    },
    [tc],
  );

  const refresh = useCallback(async () => {
    try {
      const [{ vendors: v }, { connections: c }, { setups }] = await Promise.all([
        api<{ vendors: Vendor[] }>('/v1/connectors/vendors'),
        api<{ connections: Connection[] }>('/v1/connectors'),
        api<{ setups: ThrellSetupDto[] }>('/v1/threll/setups'),
      ]);
      setVendors(v.map((vendor) => ({ ...vendor, displayName: vendorName(vendor) })));
      setConnections(c.filter((conn) => !conn.settings?.threll));
      setThrellSetups(setups);
      setLoadError(null);
    } catch (err) {
      setLoadError(translate(err));
    }
  }, [translate, vendorName]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function secretFields(vendor: string) {
    return vendors.find((v) => v.vendor === vendor)?.configFields.filter((f) => f.secret) ?? [];
  }

  async function authorize(conn: Connection) {
    setBusyId(conn.id);
    try {
      const { url } = await api<{ url: string }>(`/v1/connectors/${conn.id}/authorize-link`, {
        method: 'POST',
      });
      window.location.assign(url);
    } catch (err) {
      notify.error(translate(err));
      setBusyId(null);
    }
  }

  async function test(conn: Connection) {
    setBusyId(conn.id);
    try {
      const res = await api<{ ok: boolean; detail?: string; summary?: string; error?: string }>(
        `/v1/connectors/${conn.id}/test`,
        { method: 'POST' },
      );
      if (res.ok) notify.success(t('testOk', { detail: shortDetail(res.summary ?? res.detail) }));
      else notify.error(t('testFailed', { error: res.error ?? '' }));
      await refresh();
    } catch (err) {
      notify.error(translate(err));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(conn: Connection) {
    const ok = await confirm({
      title: t('deleteTitle'),
      message: t('deleteConfirm', { name: conn.name }),
      confirmLabel: t('delete'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    setBusyId(conn.id);
    try {
      await api(`/v1/connectors/${conn.id}`, { method: 'DELETE' });
      await refresh();
    } catch (err) {
      notify.error(translate(err));
    } finally {
      setBusyId(null);
    }
  }

  if (loadError) {
    return (
      <SettingsSection title={td('title')} description={td('subtitle')}>
        <IntegrationLoadError message={loadError} />
      </SettingsSection>
    );
  }
  if (!connections) {
    return (
      <SettingsSection title={td('title')} description={td('subtitle')}>
        <SettingsCards>
          <IntegrationCardsSkeleton count={3} />
        </SettingsCards>
      </SettingsSection>
    );
  }

  const connectedVendorIds = new Set(connections.map((c) => c.vendor));
  const availableVendors = vendors.filter((v) => !connectedVendorIds.has(v.vendor));
  const activeCount =
    connections.filter((c) => c.active && c.credentialState === 'active').length +
    threllSetups.length;

  function statusOf(conn: Connection): { tone: IntegrationTone | 'active'; label: string } {
    if (conn.credentialState === 'expired') return { tone: 'error', label: t('statusExpired') };
    if (conn.credentialState === 'revoked') return { tone: 'neutral', label: t('statusRevoked') };
    if (conn.credentialState === 'pending') return { tone: 'warning', label: t('statusPending') };
    if (conn.lastTestError) return { tone: 'error', label: t('statusError') };
    if (!conn.active) return { tone: 'neutral', label: t('statusInactive') };
    if (exposesNoTools(conn)) return { tone: 'warning', label: t('statusNoTools') };
    return { tone: 'active', label: t('statusActive') };
  }

  function primaryAction(conn: Connection) {
    const busy = busyId === conn.id;
    if (conn.needsAuthorization) {
      return (
        <SettingsRowAction onClick={() => void authorize(conn)} disabled={busy}>
          {conn.credentialState === 'expired' ? t('reconnect') : t('authorize')}
        </SettingsRowAction>
      );
    }
    if (conn.credentialState === 'pending') {
      return (
        <SettingsRowAction onClick={() => setEnterFor(conn)} disabled={busy}>
          {t('enterCredentials')}
        </SettingsRowAction>
      );
    }
    if (exposesNoTools(conn)) {
      return (
        <SettingsRowAction onClick={() => setChooseToolsFor(conn)} disabled={busy}>
          {t('chooseTools')}
        </SettingsRowAction>
      );
    }
    return (
      <SettingsRowAction onClick={() => void test(conn)} disabled={busy}>
        {t('test')}
      </SettingsRowAction>
    );
  }

  function extraActions(conn: Connection): IntegrationMoreAction[] {
    const busy = busyId === conn.id;
    const extras: IntegrationMoreAction[] = [];
    if (supportsToolPicker(conn) && !exposesNoTools(conn)) {
      extras.push({
        key: 'tools',
        label: t('chooseTools'),
        disabled: busy,
        onSelect: () => setChooseToolsFor(conn),
      });
    }
    if (conn.needsAuthorization && secretFields(conn.vendor).length > 0) {
      extras.push({
        key: 'credentials',
        label: t('enterCredentials'),
        disabled: busy,
        onSelect: () => setEnterFor(conn),
      });
    }
    return extras;
  }

  return (
    <SettingsSection
      title={td('title')}
      description={td('subtitle')}
      meta={activeCount > 0 ? t('connectedCount', { count: activeCount }) : undefined}
    >
      <SettingsCards>
        <ThrellCards setups={threllSetups} onChanged={() => void refresh()} />
        {connections.map((conn) => {
          const present = vendorPresentation(conn.vendor, conn.domain);
          const s = statusOf(conn);
          const displayName = vendors.find((v) => v.vendor === conn.vendor)?.displayName ?? conn.vendor;
          const busy = busyId === conn.id;
          const extras = extraActions(conn);
          return (
            <IntegrationCard
              key={conn.id}
              vendor={conn.vendor}
              name={displayName}
              instance={conn.name}
              description={tc(`description.${present.descriptionKey}`)}
              facts={[
                s.tone === 'active' && s.label,
                conn.audience && t(`audience.${conn.audience}`),
              ]}
              badge={
                s.tone === 'active' ? undefined : <IntegrationStatusPill tone={s.tone} label={s.label} />
              }
              action={
                <>
                  {primaryAction(conn)}
                  {extras.length > 0 ? (
                    <IntegrationMoreActions
                      title={conn.name && conn.name !== displayName ? `${displayName} · ${conn.name}` : displayName}
                      description={tc(`description.${present.descriptionKey}`)}
                      disabled={busy}
                      actions={[
                        ...extras,
                        {
                          key: 'delete',
                          label: t('delete'),
                          destructive: true,
                          disabled: busy,
                          onSelect: () => void remove(conn),
                        },
                      ]}
                    />
                  ) : (
                    <SettingsRowAction tone="destructive" onClick={() => void remove(conn)} disabled={busy}>
                      {t('delete')}
                    </SettingsRowAction>
                  )}
                </>
              }
            />
          );
        })}
        {availableVendors.map((v) => {
          const present = vendorPresentation(v.vendor, v.domain);
          return (
            <IntegrationCard
              key={v.vendor}
              vendor={v.vendor}
              name={v.displayName}
              description={tc(`description.${present.descriptionKey}`)}
              facts={[v.audience && t(`audience.${v.audience}`)]}
              action={
                <SettingsRowAction onClick={() => setConnectVendor(v)}>{t('connect')}</SettingsRowAction>
              }
            />
          );
        })}
      </SettingsCards>

      {connectVendor && (
        <ConnectConnectorDialog
          vendor={connectVendor}
          existing={editConnection ?? undefined}
          onClose={() => {
            setConnectVendor(null);
            setEditConnection(null);
            setInSetupFlow(false);
          }}
          onDone={async (saved: CreatedConnection) => {
            const vendorName = connectVendor.vendor;
            setConnectVendor(null);
            setEditConnection(null);
            await refresh();
            if (supportsToolPicker(saved)) {
              setInSetupFlow(true);
              setChooseToolsFor({
                id: saved.id,
                name: saved.name,
                vendor: vendorName,
                domain: saved.domain,
                active: true,
                credentialState: saved.credentialState,
                needsAuthorization: false,
                lastTestError: null,
                settings: saved.settings as Connection['settings'],
              });
            } else {
              setInSetupFlow(false);
            }
          }}
        />
      )}
      {chooseToolsFor && (
        <ChooseToolsDialog
          connectionId={chooseToolsFor.id}
          connectionName={chooseToolsFor.name}
          onClose={() => {
            setChooseToolsFor(null);
            setInSetupFlow(false);
          }}
          onBack={
            inSetupFlow
              ? () => {
                  const current = chooseToolsFor;
                  const vendorMeta = vendors.find((v) => v.vendor === current.vendor);
                  setChooseToolsFor(null);
                  setInSetupFlow(false);
                  if (!vendorMeta) return;
                  setEditConnection({
                    id: current.id,
                    name: current.name,
                    settings: current.settings,
                  });
                  setConnectVendor(vendorMeta);
                }
              : undefined
          }
          onDone={async () => {
            setChooseToolsFor(null);
            setInSetupFlow(false);
            await refresh();
          }}
        />
      )}
      {enterFor && (
        <EnterCredentialsDialog
          connection={enterFor}
          fields={secretFields(enterFor.vendor)}
          onClose={() => setEnterFor(null)}
          onDone={async () => {
            const completed = enterFor;
            setEnterFor(null);
            await refresh();
            if (completed && completed.domain === 'mcp') {
              setChooseToolsFor({ ...completed, credentialState: 'active' });
            }
          }}
        />
      )}
    </SettingsSection>
  );
}

function EnterCredentialsDialog({
  connection,
  fields,
  onClose,
  onDone,
}: {
  connection: Connection;
  fields: VendorField[];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const t = useTranslations('integrations.connectors');
  const translate = useTranslateError();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const missingRequired = fields.some((f) => f.required && !values[f.key]);

  async function submit() {
    setBusy(true);
    try {
      const secrets: Record<string, string> = {};
      for (const f of fields) if (values[f.key]) secrets[f.key] = values[f.key]!;
      const res = await api<{ ok: boolean; detail?: string; error?: string }>(
        `/v1/connectors/${connection.id}/credentials`,
        { method: 'POST', body: JSON.stringify({ secrets }) },
      );
      if (res.ok) notify.success(t('testOk', { detail: res.detail ?? '' }));
      else notify.info(t('savedUntested', { error: res.error ?? '' }));
      await onDone();
    } catch (err) {
      notify.error(translate(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('enterCredentialsFor', { name: connection.name })}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {fields.map((f) => (
            <VendorFieldRow
              key={f.key}
              vendor={connection.vendor}
              field={f}
              value={values[f.key] ?? ''}
              onChange={(val) => setValues((v) => ({ ...v, [f.key]: val }))}
            />
          ))}
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => void submit()} disabled={busy || missingRequired}>
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
