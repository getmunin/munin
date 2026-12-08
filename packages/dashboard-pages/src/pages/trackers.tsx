'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { stripTrailingSlashes, CreateTrackerBody, UpdateTrackerBody } from '@getmunin/types';
import { api } from '../api';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { Skeleton } from '../components/skeleton';
import { CopyableSecret } from '../components/copyable-secret';
import { useConfirm } from '../components/confirm-dialog';
import { FormField } from '../components/form-field';
import { FormError, toFormError, type FormErrorDetail } from '../components/form-error';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { useRelativeAgo } from '../lib/use-relative';
import { useCopy } from '../lib/use-copy';
import { dialogButtonClass, dialogFooterClass, dialogHintClass, dialogLabelClass } from '../lib/dialog-style';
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
  cn,
} from '@getmunin/ui';
import {
  SettingsColumn,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsRow,
  SettingsRowAction,
  SettingsRows,
  SettingsSection,
} from '../components/settings/scaffold';

interface TrackerSummary {
  id: string;
  name: string;
  allowedOrigins: string[];
  keyPrefix: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  requireVerifiedIdentity: boolean;
  hasIdentityVerificationSecret: boolean;
}

interface CreatedTracker extends TrackerSummary {
  trackerKey: string;
  identityVerificationSecret: string;
}

interface RotatedIdentity {
  trackerId: string;
  name: string;
  identityVerificationSecret: string;
}

interface RotatedKey {
  trackerId: string;
  name: string;
  trackerKey: string;
}

interface TrackerViewSummary {
  totalViews: number;
  points: Array<{ day: string; views: number }>;
}

type TrackerViewSummaries = Record<string, TrackerViewSummary>;

const KEY_DISPLAY_TIMEOUT_MS = 1500;

export function TrackersPage() {
  const t = useTranslations('dashboard.trackers');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();
  const [trackers, setTrackers] = useState<TrackerSummary[] | null>(null);
  const [viewsSummary, setViewsSummary] = useState<TrackerViewSummaries>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<TrackerSummary | null>(null);
  const [rotatedIdentity, setRotatedIdentity] = useState<RotatedIdentity | null>(null);
  const [rotatedKey, setRotatedKey] = useState<RotatedKey | null>(null);
  const [embedFor, setEmbedFor] = useState<TrackerSummary | null>(null);

  const load = useCallback(async () => {
    const [res, summary] = await Promise.all([
      api<{ items: TrackerSummary[] }>('/v1/analytics/trackers'),
      api<TrackerViewSummaries>('/v1/analytics/trackers/views-summary').catch(() => ({})),
    ]);
    setTrackers(res.items);
    setViewsSummary(summary);
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();
  const neverFiredCount = trackers?.filter((tr) => !tr.lastUsedAt).length ?? 0;

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  async function rotateKey(tracker: TrackerSummary) {
    const ok = await confirm({
      title: t('rotateKeyConfirmTitle'),
      message: t('rotateKeyConfirm', { name: tracker.name }),
      confirmLabel: t('rotateKey'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      const result = await api<{ trackerKey: string }>(
        `/v1/analytics/trackers/${tracker.id}/rotate-key`,
        { method: 'POST' },
      );
      setRotatedKey({
        trackerId: tracker.id,
        name: tracker.name,
        trackerKey: result.trackerKey,
      });
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.rotateKey'));
    }
  }

  async function rotateIdentity(tracker: TrackerSummary) {
    const ok = await confirm({
      title: t('rotateIdentityConfirmTitle'),
      message: t('rotateIdentityConfirm', { name: tracker.name }),
      confirmLabel: t('rotateIdentity'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      const result = await api<{ identityVerificationSecret: string }>(
        `/v1/analytics/trackers/${tracker.id}/rotate-identity-secret`,
        { method: 'POST' },
      );
      setRotatedIdentity({
        trackerId: tracker.id,
        name: tracker.name,
        identityVerificationSecret: result.identityVerificationSecret,
      });
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.rotate'));
    }
  }

  async function revoke(tracker: TrackerSummary) {
    const ok = await confirm({
      title: t('revokeConfirmTitle'),
      message: t('revokeConfirm', { name: tracker.name }),
      confirmLabel: t('revoke'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/v1/analytics/trackers/${tracker.id}/revoke`, { method: 'POST' });
      await tryLoad();
      notify.success(t('revoked'));
    } catch (err) {
      notify.error(translate(err) || t('errors.revoke'));
    }
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('trackers', loadError, () => void retry(), retrying)}
      />
    );
  }

  return (
    <SettingsColumn>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      <SettingsSection
        title={t('trackersTitle')}
        description={
          neverFiredCount > 0 ? t('neverFiredCount', { count: neverFiredCount }) : undefined
        }
        action={<Button onClick={() => setCreateOpen(true)}>{t('addTracker')}</Button>}
      >
        {trackers === null ? (
          <SettingsRows>
            <div role="status" aria-busy="true">
              <span className="sr-only">{tCommon('loading')}</span>
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-2 py-[22px]">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-72 max-w-full" />
                </div>
              ))}
            </div>
          </SettingsRows>
        ) : (
          <SettingsRows>
            {trackers.length === 0 ? (
              <SettingsEmptyRow>
                <span className="block font-medium text-ink dark:text-foreground">
                  {t('emptyTitle')}
                </span>
                {t.rich('emptyBody', {
                  tag: (chunks) => (
                    <code className="font-mono text-[13px] text-ink-soft dark:text-foreground/80">&lt;{chunks}&gt;</code>
                  ),
                })}
                <ul className="mt-3 space-y-1.5">
                  {(['pages', 'searches', 'sources'] as const).map((key) => (
                    <li key={key} className="flex gap-2.5">
                      <span aria-hidden className="mt-[0.6em] size-1 shrink-0 rounded-full bg-ink-mute" />
                      {t(`emptyPoints.${key}`)}
                    </li>
                  ))}
                </ul>
                <code className="mt-4 block overflow-x-auto whitespace-pre rounded-input bg-paper-deep px-3 py-2.5 font-mono text-[13px] text-ink-soft dark:bg-card dark:text-foreground/80">
                  {`<script async src="${stripTrailingSlashes(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001')}/tracker.js" data-key="mn_track_…"></script>`}
                </code>
              </SettingsEmptyRow>
            ) : (
              trackers.map((tr) => (
                <TrackerRow
                  key={tr.id}
                  tracker={tr}
                  viewSummary={viewsSummary[tr.id] ?? null}
                  onEdit={() => setEditing(tr)}
                  onShowEmbed={() => setEmbedFor(tr)}
                />
              ))
            )}
          </SettingsRows>
        )}
      </SettingsSection>

      <CreateTrackerDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          void tryLoad();
        }}
      />

      {editing && (
        <EditTrackerDialog
          tracker={editing}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          onSaved={() => {
            void tryLoad();
          }}
          onRotateKey={() => {
            const tr = editing;
            setEditing(null);
            void rotateKey(tr);
          }}
          onRotateIdentity={() => {
            const tr = editing;
            setEditing(null);
            void rotateIdentity(tr);
          }}
          onRevoke={() => {
            const tr = editing;
            setEditing(null);
            void revoke(tr);
          }}
        />
      )}

      {rotatedIdentity && (
        <RotatedIdentityDialog
          rotated={rotatedIdentity}
          onClose={() => setRotatedIdentity(null)}
        />
      )}

      {rotatedKey && (
        <RotatedKeyDialog rotated={rotatedKey} onClose={() => setRotatedKey(null)} />
      )}

      {embedFor && (
        <EmbedSnippetDialog tracker={embedFor} onClose={() => setEmbedFor(null)} />
      )}
    </SettingsColumn>
  );
}

function originHost(origin: string): string {
  try {
    return new URL(origin).host || origin;
  } catch {
    return origin;
  }
}

function TrackerRow({
  tracker,
  viewSummary,
  onEdit,
  onShowEmbed,
}: {
  tracker: TrackerSummary;
  viewSummary: TrackerViewSummary | null;
  onEdit: () => void;
  onShowEmbed: () => void;
}) {
  const t = useTranslations('dashboard.trackers');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const ago = useRelativeAgo();
  const origins = tracker.allowedOrigins;
  const host =
    origins.length > 0
      ? `${originHost(origins[0]!)}${origins.length > 1 ? ` +${origins.length - 1}` : ''}`
      : t('anyOrigin');
  const hasFired = tracker.lastUsedAt !== null;
  const status = hasFired
    ? t('status.receiving', { time: ago(tracker.lastUsedAt!) })
    : t('status.neverFired');
  const totalViews = viewSummary?.totalViews ?? 0;

  return (
    <SettingsRow
      title={tracker.name}
      description={
        <>
          <span className="block">
            {host}
            {tracker.keyPrefix ? (
              <>
                {' · '}
                <span className="font-mono text-[13px]">{tracker.keyPrefix}…</span>
              </>
            ) : null}
          </span>
          <span className="mt-0.5 block text-[13px] leading-[1.45]">
            <span className={hasFired ? undefined : 'text-warning'}>{status}</span>
            {' · '}
            <span className="font-mono tabular-nums text-ink dark:text-foreground">
              {format.number(totalViews)}
            </span>{' '}
            {t('viewsLabel')}
          </span>
        </>
      }
      action={
        <>
          <SettingsRowAction onClick={onShowEmbed}>
            {hasFired ? t('showEmbed') : t('install')}
          </SettingsRowAction>
          <SettingsRowAction onClick={onEdit}>{tCommon('edit')}</SettingsRowAction>
        </>
      }
    />
  );
}

function CreateTrackerDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const t = useTranslations('dashboard.trackers');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState('');
  const [originAllowlist, setOriginAllowlist] = useState('');
  const [originsError, setOriginsError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedTracker | null>(null);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setOriginAllowlist('');
      setOriginsError(null);
      setCreated(null);
      setSubmitError(null);
      setCreating(false);
    }
  }, [open]);

  async function submit() {
    if (!name.trim()) return;
    const allowlist = originAllowlist
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsed = CreateTrackerBody.safeParse({
      name: name.trim(),
      allowedOrigins: allowlist,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues.find(
        (i) => Array.isArray(i.path) && i.path[0] === 'allowedOrigins',
      );
      const badIndex = issue?.path[1];
      const badValue = typeof badIndex === 'number' ? allowlist[badIndex] : undefined;
      setOriginsError(t('originsInvalid', { invalid: badValue ?? allowlist.join(', ') }));
      return;
    }
    setOriginsError(null);
    setCreating(true);
    setSubmitError(null);
    try {
      const result = await api<CreatedTracker>('/v1/analytics/trackers', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setCreated(result);
      onCreated();
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.create')));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>{t('createdTitle')}</DialogTitle>
              <DialogDescription>
                {t('createdDescription', { name: created.name })}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4 mt-2">
              <CopyableSecret label={t('keyLabelTracker')} value={created.trackerKey} />
              <CopyableSecret
                label={t('keyLabelIdentitySecret')}
                value={created.identityVerificationSecret}
                hint={t('identitySecretHint')}
              />
            </div>
            <DialogFooter className={dialogFooterClass}>
              <Button
                variant="accent"
                className={dialogButtonClass}
                onClick={() => onOpenChange(false)}
              >
                {tCommon('gotIt')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('createTitle')}</DialogTitle>
              <DialogDescription>{t('createDescription')}</DialogDescription>
            </DialogHeader>
            <form
              className="mt-4 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <FormField label={t('nameLabel')} hint={t('nameHint')}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('namePlaceholder')}
                  required
                  autoFocus
                />
              </FormField>
              <FormField label={t('originsLabel')} hint={t('originsHint')}>
                <Input
                  value={originAllowlist}
                  onChange={(e) => {
                    setOriginAllowlist(e.target.value);
                    if (originsError) setOriginsError(null);
                  }}
                  placeholder="https://example.com, https://www.example.com"
                  required={trackerAllowlistRequired()}
                  aria-invalid={originsError ? true : undefined}
                />
                {originsError && (
                  <p className="text-[14.5px] text-destructive" role="alert">
                    {originsError}
                  </p>
                )}
              </FormField>
              {submitError && <FormError detail={submitError} />}

              <DialogFooter className={dialogFooterClass}>
                <Button
                  type="button"
                  variant="outline"
                  className={dialogButtonClass}
                  onClick={() => onOpenChange(false)}
                >
                  {tCommon('cancel')}
                </Button>
                <Button
                  type="submit"
                  variant="accent"
                  className={dialogButtonClass}
                  disabled={creating}
                >
                  {creating ? tCommon('creating') : t('createSubmit')}
                  <span aria-hidden className="ml-1 font-mono">↵</span>
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditTrackerDialog({
  tracker,
  onOpenChange,
  onSaved,
  onRotateKey,
  onRotateIdentity,
  onRevoke,
}: {
  tracker: TrackerSummary;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  onRotateKey: () => void;
  onRotateIdentity: () => void;
  onRevoke: () => void;
}) {
  const t = useTranslations('dashboard.trackers');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState(tracker.name);
  const [originAllowlist, setOriginAllowlist] = useState(tracker.allowedOrigins.join(', '));
  const [originsError, setOriginsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);

  useEffect(() => {
    setName(tracker.name);
    setOriginAllowlist(tracker.allowedOrigins.join(', '));
    setOriginsError(null);
    setSubmitError(null);
    setSaving(false);
  }, [tracker]);

  async function submit() {
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const allowlist = originAllowlist
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const previous = tracker.allowedOrigins;
    const originsChanged =
      allowlist.length !== previous.length || allowlist.some((o, i) => o !== previous[i]);
    const parsed = UpdateTrackerBody.safeParse({
      name: trimmedName !== tracker.name ? trimmedName : undefined,
      allowedOrigins: originsChanged ? allowlist : undefined,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues.find(
        (i) => Array.isArray(i.path) && i.path[0] === 'allowedOrigins',
      );
      const badIndex = issue?.path[1];
      const badValue = typeof badIndex === 'number' ? allowlist[badIndex] : undefined;
      setOriginsError(t('originsInvalid', { invalid: badValue ?? allowlist.join(', ') }));
      return;
    }
    setOriginsError(null);
    setSaving(true);
    setSubmitError(null);
    try {
      await api(`/v1/analytics/trackers/${tracker.id}`, {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
      onSaved();
      notify.success(tCommon('saved'));
      onOpenChange(false);
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.update')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('editTitle')}</DialogTitle>
          <DialogDescription>{t('editDescription', { name: tracker.name })}</DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField label={t('nameLabel')} hint={t('nameHint')}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('namePlaceholder')}
              required
              autoFocus
            />
          </FormField>
          <FormField label={t('originsLabel')} hint={t('originsHint')}>
            <Input
              value={originAllowlist}
              onChange={(e) => {
                setOriginAllowlist(e.target.value);
                if (originsError) setOriginsError(null);
              }}
              placeholder="https://example.com, https://www.example.com"
              required={trackerAllowlistRequired()}
              aria-invalid={originsError ? true : undefined}
            />
            {originsError && (
              <p className="text-[14.5px] text-destructive" role="alert">
                {originsError}
              </p>
            )}
          </FormField>
          {submitError && <FormError detail={submitError} />}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t-[1px] border-rule-soft pt-4 dark:border-rule-on-dark">
            <SettingsRowAction onClick={onRotateKey} disabled={saving}>
              {t('rotateKey')}
            </SettingsRowAction>
            <SettingsRowAction onClick={onRotateIdentity} disabled={saving}>
              {t('rotateIdentity')}
            </SettingsRowAction>
            <SettingsRowAction tone="destructive" onClick={onRevoke} disabled={saving}>
              {t('revoke')}
            </SettingsRowAction>
          </div>

          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={() => onOpenChange(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button type="submit" variant="accent" className={dialogButtonClass} disabled={saving}>
              {saving ? tCommon('saving') : tCommon('saveChanges')}
              <span aria-hidden className="ml-1 font-mono">↵</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function trackerAllowlistRequired(): boolean {
  const raw = process.env.NEXT_PUBLIC_TRACKER_REQUIRE_ALLOWLIST?.trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

function RotatedIdentityDialog({
  rotated,
  onClose,
}: {
  rotated: RotatedIdentity;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.trackers');
  const tCommon = useTranslations('common');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('rotatedIdentityTitle')}</DialogTitle>
          <DialogDescription>
            {t('rotatedIdentityDescription', { name: rotated.name })}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2">
          <CopyableSecret
            label={t('keyLabelIdentitySecret')}
            value={rotated.identityVerificationSecret}
            hint={t('identitySecretHint')}
          />
        </div>
        <DialogFooter className={dialogFooterClass}>
          <Button variant="accent" className={dialogButtonClass} onClick={onClose}>
            {tCommon('gotIt')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RotatedKeyDialog({
  rotated,
  onClose,
}: {
  rotated: RotatedKey;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.trackers');
  const tCommon = useTranslations('common');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('rotatedKeyTitle')}</DialogTitle>
          <DialogDescription>
            {t('rotatedKeyDescription', { name: rotated.name })}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2">
          <CopyableSecret label={t('keyLabelTracker')} value={rotated.trackerKey} />
        </div>
        <DialogFooter className={dialogFooterClass}>
          <Button variant="accent" className={dialogButtonClass} onClick={onClose}>
            {tCommon('gotIt')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const HASH_SNIPPETS: Array<{
  language: string;
  label: string;
  build: () => string;
}> = [
  {
    language: 'node',
    label: 'Node.js',
    build: () => `// Sign the visitor id (from window.mn.getVisitorId()) together with your user id.
import crypto from 'node:crypto';
const userHash = crypto
  .createHmac('sha256', process.env.MUNIN_TRACKER_IDENTITY_SECRET)
  .update(\`\${externalId}:\${visitorId}\`) // stable user id + window.mn.getVisitorId()
  .digest('hex');`,
  },
  {
    language: 'ruby',
    label: 'Ruby',
    build: () => `require 'openssl'
user_hash = OpenSSL::HMAC.hexdigest(
  'sha256', ENV['MUNIN_TRACKER_IDENTITY_SECRET'], "#{external_id}:#{visitor_id}"
)`,
  },
  {
    language: 'php',
    label: 'PHP',
    build: () => `$userHash = hash_hmac(
  'sha256',
  "$externalId:$visitorId",
  getenv('MUNIN_TRACKER_IDENTITY_SECRET')
);`,
  },
  {
    language: 'python',
    label: 'Python',
    build: () => `import hmac, hashlib, os
user_hash = hmac.new(
    os.environ['MUNIN_TRACKER_IDENTITY_SECRET'].encode(),
    f"{external_id}:{visitor_id}".encode(),
    hashlib.sha256,
).hexdigest()`,
  },
];

function EmbedSnippetDialog({
  tracker,
  onClose,
}: {
  tracker: TrackerSummary;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.trackers');
  const tCommon = useTranslations('common');
  const [language, setLanguage] = useState(HASH_SNIPPETS[0]!.language);

  const host = stripTrailingSlashes(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001');
  const scriptSnippet = [
    `<script async src="${host}/tracker.js" data-key="<your tracker key>"></script>`,
    ``,
    `<script>`,
    `  // On the first authenticated page load, link the visitor to your user:`,
    `  const go = () => {`,
    `    const visitorId = window.mn.getVisitorId();`,
    `    // POST { externalId, visitorId } to your server, get back userHash, then:`,
    `    window.mn.identify(externalId, userHash);`,
    `  };`,
    `  window.mn?.ready`,
    `    ? go()`,
    `    : document.addEventListener('munin:ready', go, { once: true });`,
    `</script>`,
  ].join('\n');

  const hashSnippet = HASH_SNIPPETS.find((s) => s.language === language)!.build();

  const snippetCopy = useCopy(KEY_DISPLAY_TIMEOUT_MS);
  const hashCopy = useCopy(KEY_DISPLAY_TIMEOUT_MS);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('embed.title', { name: tracker.name })}</DialogTitle>
          <DialogDescription>{t('embed.description')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-8 py-2">
          <div className="space-y-3">
            <Label className={dialogLabelClass}>{t('embed.scriptLabel')}</Label>
            <pre className="overflow-x-auto rounded-card bg-paper-deep px-3.5 py-2.5 font-mono text-[13px] text-ink dark:bg-secondary dark:text-foreground">
              {scriptSnippet}
            </pre>
            <Button variant="outline" size="sm" onClick={() => snippetCopy.copy(scriptSnippet)}>
              <Copy className="size-4" />
              {snippetCopy.copied ? tCommon('copied') : t('embed.copyScript')}
            </Button>
            <p className={dialogHintClass}>{t('embed.scriptHint')}</p>
          </div>

          <div className="space-y-3">
            <Label className={dialogLabelClass}>{t('embed.hashLabel')}</Label>
            <p className={dialogHintClass}>{t('embed.hashHint')}</p>
            <div className="flex w-fit rounded-full bg-paper-deep p-1 gap-1 dark:bg-white/[0.06]">
              {HASH_SNIPPETS.map((s) => {
                const active = s.language === language;
                return (
                  <button
                    key={s.language}
                    type="button"
                    onClick={() => setLanguage(s.language)}
                    className={cn(
                      'w-24 h-7 rounded-full px-2.5 text-[13px] font-medium transition-colors duration-fast ease-munin',
                      active
                        ? 'bg-paper text-ink shadow-sm dark:bg-secondary dark:text-foreground'
                        : 'text-ink-mute hover:text-ink dark:text-foreground/70 dark:hover:text-foreground',
                    )}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <pre className="overflow-x-auto rounded-card bg-paper-deep px-3.5 py-2.5 font-mono text-[13px] text-ink dark:bg-secondary dark:text-foreground">
              {hashSnippet}
            </pre>
            <Button variant="outline" size="sm" onClick={() => hashCopy.copy(hashSnippet)}>
              <Copy className="size-4" />
              {hashCopy.copied ? tCommon('copied') : t('embed.copyHash')}
            </Button>
          </div>
        </div>
        <DialogFooter className={dialogFooterClass}>
          <Button type="button" variant="accent" className={dialogButtonClass} onClick={onClose}>
            {tCommon('done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
