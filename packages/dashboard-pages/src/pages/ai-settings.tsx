'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@getmunin/ui';
import {
  PROVIDER_PRESETS,
  type AgentConfigDto,
  type ListModelsResult,
  type ProviderPreset,
} from '../components/agent-config/types';
import { useAgentConfig } from '../components/agent-config/use-agent-config';
import { ProviderCard } from '../components/agent-config/provider-card';
import { ModelsCard } from '../components/agent-config/models-card';
import { IdentityCard } from '../components/assistants/identity-card';
import { useAssistant } from '../components/assistants/use-assistant';
import { LoadFailed } from '../components/load-failed';
import { Skeleton } from '../components/skeleton';
import {
  SettingsColumn,
  SettingsEditRow,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsRow,
  SettingsRowAction,
  SettingsRows,
  SettingsSection,
} from '../components/settings/scaffold';
import { notify } from '../lib/notify';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';

interface AiSettingsPageProps {
  extraPresets?: ProviderPreset[];
  defaultPresetId?: string;
  providerLede?: string;
  slot?: ReactNode;
}

export function AiSettingsPage({
  extraPresets,
  defaultPresetId,
  providerLede,
  slot,
}: AiSettingsPageProps = {}) {
  const t = useTranslations('agentSetup');
  const tList = useTranslations('assistants.list');
  const tIdentity = useTranslations('assistants.identity');
  const tCommon = useTranslations('common');

  const {
    config,
    loadError: configError,
    hasLoadedOnce: configLoaded,
    retrying,
    retry,
    models,
    setConfig,
    setModels,
  } = useAgentConfig();
  const { assistant, setAssistant } = useAssistant();

  const [editingIdentity, setEditingIdentity] = useState(false);
  const [editingProvider, setEditingProvider] = useState(false);
  const [editingModels, setEditingModels] = useState(false);

  const buildLoadFailedProps = useSettingsLoadFailedProps();

  if (configError && !configLoaded) {
    return (
      <LoadFailed {...buildLoadFailedProps('ai', configError, () => void retry(), retrying)} />
    );
  }

  const managedPreset = (extraPresets ?? []).find((p) => p.managed);
  const isManaged = !!managedPreset && config != null && !config.providerApiKeySet;
  const managedModelsResult =
    isManaged && (managedPreset?.models?.length ?? 0) > 0
      ? { supported: true, models: managedPreset?.models ?? [] }
      : null;

  function providerSaved(updated: AgentConfigDto, result: ListModelsResult) {
    setConfig(updated);
    setModels(result);
    setEditingProvider(false);
    notify.success(
      result.supported
        ? t('connection.testOk', { count: result.models.length })
        : t('connection.testUnsupported'),
    );
  }

  const assistantName = assistant?.name?.trim() ?? '';
  const credentialed = config != null && (config.providerApiKeySet || isManaged);

  return (
    <SettingsColumn>
      <SettingsPageHeader
        eyebrow={t('settings.eyebrow')}
        title={t.rich('settings.title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('settings.lede')}
      />

      {slot}

      <SettingsSection
        title={tList('persona.title')}
        meta={tList('persona.meta')}
        description={tList('persona.blurb')}
      >
        {assistant ? (
          <SettingsRows>
            <SettingsEditRow
              title={tIdentity('nameLabel')}
              value={assistantName || tIdentity('nameUnset')}
              editLabel={tCommon('edit')}
              dialogTitle={tList('persona.title')}
              dialogDescription={tIdentity('blurb')}
              open={editingIdentity}
              onOpenChange={setEditingIdentity}
            >
              <IdentityCard
                headless
                assistant={assistant}
                onSaved={(updated) => {
                  setAssistant(updated);
                  setEditingIdentity(false);
                }}
              />
            </SettingsEditRow>
          </SettingsRows>
        ) : (
          <RowSkeleton />
        )}
      </SettingsSection>

      <SettingsSection
        title={tList('provider.title')}
        meta={tList('provider.meta')}
        description={providerLede ?? tList('provider.blurb')}
      >
        {config ? (
          <>
            <SettingsRows>
              <ProviderRow
                config={config}
                extraPresets={extraPresets}
                managedPreset={isManaged ? managedPreset : undefined}
                onEdit={() => setEditingProvider(true)}
              />
            </SettingsRows>
            <Dialog open={editingProvider} onOpenChange={setEditingProvider}>
              <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[640px] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{tList('provider.title')}</DialogTitle>
                  <DialogDescription>{providerLede ?? tList('provider.blurb')}</DialogDescription>
                </DialogHeader>
                <ProviderCard
                  headless
                  config={config}
                  extraPresets={extraPresets}
                  defaultPresetId={defaultPresetId}
                  lede={providerLede}
                  onSaved={providerSaved}
                />
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <RowSkeleton />
        )}
      </SettingsSection>

      <SettingsSection
        title={tList('models.title')}
        meta={tList('models.meta')}
        description={tList('models.blurb')}
      >
        {config ? (
          <>
            <SettingsRows>
              {credentialed ? (
                <>
                  <SettingsRow
                    title={t('models.fast')}
                    description={<ModelId>{config.fastModel || '—'}</ModelId>}
                    action={
                      <SettingsRowAction onClick={() => setEditingModels(true)}>
                        {tCommon('edit')}
                      </SettingsRowAction>
                    }
                  />
                  <SettingsRow
                    title={t('models.smart')}
                    description={
                      config.smartModel ? (
                        <ModelId>{config.smartModel}</ModelId>
                      ) : (
                        t('models.smartSameAsFast')
                      )
                    }
                    action={
                      <SettingsRowAction onClick={() => setEditingModels(true)}>
                        {tCommon('edit')}
                      </SettingsRowAction>
                    }
                  />
                </>
              ) : (
                <SettingsEmptyRow>{t('models.needKey')}</SettingsEmptyRow>
              )}
            </SettingsRows>
            <Dialog open={editingModels} onOpenChange={setEditingModels}>
              <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[560px] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{tList('models.title')}</DialogTitle>
                  <DialogDescription>{tList('models.blurb')}</DialogDescription>
                </DialogHeader>
                <ModelsCard
                  headless
                  config={config}
                  models={managedModelsResult ?? models}
                  managed={isManaged}
                  onSaved={(updated) => {
                    setConfig(updated);
                    setEditingModels(false);
                  }}
                />
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <RowSkeleton />
        )}
      </SettingsSection>
    </SettingsColumn>
  );
}

function ProviderRow({
  config,
  extraPresets,
  managedPreset,
  onEdit,
}: {
  config: AgentConfigDto;
  extraPresets?: ProviderPreset[];
  managedPreset?: ProviderPreset;
  onEdit: () => void;
}) {
  const t = useTranslations('agentSetup');
  const tCommon = useTranslations('common');

  if (managedPreset) {
    return (
      <SettingsRow
        title={managedPreset.name}
        description={managedPreset.description}
        action={<SettingsRowAction onClick={onEdit}>{tCommon('edit')}</SettingsRowAction>}
      />
    );
  }

  const presets: ProviderPreset[] = [
    ...(extraPresets ?? []).filter((p) => !p.managed),
    ...PROVIDER_PRESETS,
  ];
  const match = presets.find((p) => p.url !== '' && p.url === config.providerBaseUrl);
  const title = match?.name ?? (hostOf(config.providerBaseUrl) || 'Custom');

  return (
    <SettingsRow
      title={title}
      description={
        <>
          {config.providerBaseUrl ? (
            <>
              <span className="font-mono text-[13px]">{config.providerBaseUrl}</span>
              {' · '}
            </>
          ) : null}
          {config.providerApiKeySet ? t('provider.keyStored') : t('provider.keyMissing')}
        </>
      }
      action={
        <SettingsRowAction onClick={onEdit}>
          {config.providerApiKeySet ? tCommon('edit') : t('provider.configure')}
        </SettingsRowAction>
      }
    />
  );
}

function ModelId({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[13px]">{children}</span>;
}

function hostOf(url: string): string {
  try {
    return new URL(url.trim()).host;
  } catch {
    return url.trim();
  }
}

function RowSkeleton() {
  const tCommon = useTranslations('common');
  return (
    <div role="status" aria-busy="true" className="space-y-2 py-[22px]">
      <span className="sr-only">{tCommon('loading')}</span>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-56" />
    </div>
  );
}
