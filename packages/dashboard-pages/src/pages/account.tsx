'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useTranslations } from 'next-intl';
import { ImageIcon } from 'lucide-react';
import { Button, DialogFooter, Input } from '@getmunin/ui';
import { api } from '../api';
import { invalidateActiveMembershipCache } from '../auth/use-active-role';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { Skeleton } from '../components/skeleton';
import {
  SaveButton,
  SettingsColumn,
  SettingsEditRow,
  SettingsPageHeader,
  SettingsRow,
  SettingsRowAction,
  SettingsRows,
  SettingsSection,
} from '../components/settings/scaffold';
import { prepareImageForUpload } from '../lib/upload-image';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';

interface OrgDto {
  id: string;
  name: string;
  slug: string;
  settings: Record<string, unknown>;
  logoUrl: string | null;
  createdAt: string;
}

const LOGO_ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml';
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export interface AccountPageProps {
  extraSections?: ReactNode;
}

export function AccountPage({ extraSections }: AccountPageProps) {
  const t = useTranslations('dashboard.account');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();

  const [org, setOrg] = useState<OrgDto | null>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const data = await api<OrgDto>('/v1/orgs/me');
    setOrg(data);
    setName(data.name);
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  const trimmed = name.trim();
  const dirty = !!org && trimmed.length > 0 && trimmed !== org.name;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!dirty || saving) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api<OrgDto>('/v1/orgs/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: trimmed }),
      });
      invalidateActiveMembershipCache();
      setOrg(updated);
      setName(updated.name);
      setEditing(false);
    } catch (err) {
      setError(translate(err) || t('errors.save'));
    } finally {
      setSaving(false);
    }
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('settings', loadError, () => void retry(), retrying)}
      />
    );
  }

  const openEditor = (next: boolean) => {
    if (next && org) {
      setName(org.name);
      setError(null);
    }
    setEditing(next);
  };

  return (
    <SettingsColumn>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      <SettingsSection title={t('orgSectionTitle')}>
        {org === null ? (
          <div role="status" aria-busy="true" className="space-y-2 py-[22px]">
            <span className="sr-only">{tCommon('loading')}</span>
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        ) : (
          <SettingsRows>
            <SettingsEditRow
              title={t('orgNameLabel')}
              value={org.name}
              editLabel={tCommon('edit')}
              dialogTitle={t('orgNameLabel')}
              dialogDescription={t('orgNameHint')}
              open={editing}
              onOpenChange={openEditor}
            >
              <form className="space-y-2" onSubmit={(e) => void submit(e)}>
                <label htmlFor="org-name" className="sr-only">
                  {t('orgNameLabel')}
                </label>
                <Input
                  id="org-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('orgNamePlaceholder')}
                  maxLength={128}
                  disabled={saving}
                  aria-invalid={error ? true : undefined}
                  autoFocus
                />
                {error ? (
                  <p className="text-[14.5px] text-destructive" role="alert">
                    {error}
                  </p>
                ) : null}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => openEditor(false)}>
                    {tCommon('cancel')}
                  </Button>
                  <SaveButton
                    type="submit"
                    dirty={dirty}
                    saving={saving}
                    label={tCommon('save')}
                    savingLabel={tCommon('saving')}
                  />
                </DialogFooter>
              </form>
            </SettingsEditRow>
            <OrgLogoRow org={org} onChange={setOrg} />
          </SettingsRows>
        )}
      </SettingsSection>

      {extraSections}
    </SettingsColumn>
  );
}

function OrgLogoRow({ org, onChange }: { org: OrgDto; onChange: (next: OrgDto) => void }) {
  const t = useTranslations('dashboard.account');
  const translate = useTranslateError();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    if (busy) return;
    setBusy('upload');
    setError(null);
    try {
      const prepared = await prepareImageForUpload(file);
      if (prepared.blob.size > LOGO_MAX_BYTES) {
        setError(translate({ code: 'org_logo_too_large' }) || t('logoErrors.upload'));
        return;
      }
      const updated = await api<OrgDto>('/v1/orgs/me/logo', {
        method: 'PUT',
        body: prepared.blob,
        headers: { 'Content-Type': prepared.mime },
      });
      invalidateActiveMembershipCache();
      onChange(updated);
    } catch (err) {
      setError(translate(err) || t('logoErrors.upload'));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy('remove');
    setError(null);
    try {
      const updated = await api<OrgDto>('/v1/orgs/me/logo', { method: 'DELETE' });
      invalidateActiveMembershipCache();
      onChange(updated);
    } catch (err) {
      setError(translate(err) || t('logoErrors.remove'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
        <SettingsRow
          leading={
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-paper-deep dark:bg-secondary">
              {org.logoUrl ? (
                <img src={org.logoUrl} alt={t('logoAlt')} className="size-full object-contain" />
              ) : (
                <ImageIcon aria-hidden className="size-5 text-ink-mute" strokeWidth={1.75} />
              )}
            </span>
          }
          title={t('logoLabel')}
          description={
            error ? (
              <span className="text-destructive" role="alert">
                {error}
              </span>
            ) : org.logoUrl ? (
              t('logoHint')
            ) : (
              `${t('logoEmpty')} ${t('logoHint')}`
            )
          }
          action={
            <>
              {org.logoUrl ? (
                <SettingsRowAction
                  tone="destructive"
                  onClick={() => void remove()}
                  disabled={busy !== null}
                >
                  {busy === 'remove' ? t('logoRemoving') : t('logoRemove')}
                </SettingsRowAction>
              ) : null}
              <SettingsRowAction onClick={() => inputRef.current?.click()} disabled={busy !== null}>
                {busy === 'upload'
                  ? t('logoUploading')
                  : org.logoUrl
                    ? t('logoReplace')
                    : t('logoUpload')}
              </SettingsRowAction>
            </>
          }
        />
      <input
        ref={inputRef}
        id="org-logo"
        type="file"
        accept={LOGO_ACCEPT}
        aria-label={t('logoLabel')}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void upload(file);
        }}
      />
    </>
  );
}
