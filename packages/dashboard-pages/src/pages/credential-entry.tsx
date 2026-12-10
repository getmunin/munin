'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Button, Card, CardContent, CardHeader, CardTitle, Hero, Input, Label } from '@getmunin/ui';
import { ApiError, api } from '../api';
import { useTranslateError } from '../i18n/translate-error';

interface Field {
  key: string;
  label: string;
  required: boolean;
  placeholder?: string;
}

interface SubmitResult {
  ok: boolean;
  saved: boolean;
  detail?: string;
  error?: string;
}

interface Pending {
  label: string;
  vendor: string;
  fields: Field[];
}

export function CredentialEntryPage() {
  const t = useTranslations('credentialEntry');
  const translate = useTranslateError();
  const token = useSearchParams().get('token') ?? '';
  const [pending, setPending] = useState<Pending | null>(null);
  const [loadError, setLoadError] = useState<{ message: string; fields: string[] } | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ ok: boolean; saved: boolean; detail?: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    if (!token) {
      setLoadError({ message: t('invalid'), fields: [] });
      return;
    }
    try {
      const p = await api<Pending>(`/v1/credentials?token=${encodeURIComponent(token)}`, {
        anonymous: true,
      });
      setPending(p);
      setLoadError(null);
    } catch (err) {
      setLoadError({
        message: translate(err),
        fields: err instanceof ApiError ? err.fieldErrors.map((fe) => fe.field) : [],
      });
    }
  }, [token, t, translate]);

  useEffect(() => {
    void load();
  }, [load]);

  async function send(path: string, body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await api<SubmitResult>(path, {
        method: 'POST',
        anonymous: true,
        body: JSON.stringify({ token, ...body }),
      });
      setDone({
        ok: res.ok,
        saved: res.saved,
        detail: res.ok ? res.detail : (res.error ?? t('savedButUntested')),
      });
    } catch (err) {
      setDone((prev) => ({ ok: false, saved: prev?.saved ?? false, detail: translate(err) }));
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    setValues({});
    setDone(null);
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Hero eyebrow={t('eyebrow')} title={t('title')} lede={t('lede')} />
      <Card className="mt-8">
        {loadError ? (
          <CardContent className="space-y-2">
            <p className="text-sm text-destructive">{loadError.message}</p>
            {loadError.fields.length > 0 && (
              <p className="text-[13px] text-muted-foreground">
                {t('missingFields', { fields: loadError.fields.join(', ') })}
              </p>
            )}
          </CardContent>
        ) : done ? (
          <CardContent className="space-y-4">
            <p className={`text-sm ${done.ok ? 'text-foreground' : 'text-destructive'}`}>
              {done.ok ? t('successBody') : done.saved ? t('savedButFailed') : t('failure')}
            </p>
            {done.detail && <p className="text-[13px] text-muted-foreground">{done.detail}</p>}
            {!done.ok && done.saved && (
              <>
                <p className="text-[13px] text-muted-foreground">{t('activationDelay')}</p>
                <Button
                  type="button"
                  className="w-full"
                  disabled={busy}
                  onClick={() => void send('/v1/credentials/retest', {})}
                >
                  {busy ? t('testing') : t('testAgain')}
                </Button>
              </>
            )}
            {!done.ok && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={busy}
                onClick={retry}
              >
                {done.saved ? t('reenter') : t('retry')}
              </Button>
            )}
          </CardContent>
        ) : !pending ? (
          <CardContent>
            <p className="text-sm text-muted-foreground">{t('loading')}</p>
          </CardContent>
        ) : (
          <>
            <CardHeader>
              <CardTitle>{pending.label}</CardTitle>
              <p className="text-sm text-muted-foreground">{t('for', { vendor: pending.vendor })}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {pending.fields.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <Label>{f.label}</Label>
                  <Input
                    type="password"
                    autoComplete="off"
                    value={values[f.key] ?? ''}
                    placeholder={f.placeholder}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                </div>
              ))}
              <Button
                type="button"
                className="w-full"
                onClick={() => void send('/v1/credentials', { secrets: values })}
                disabled={busy || pending.fields.some((f) => f.required && !values[f.key])}
              >
                {t('submit')}
              </Button>
              <p className="text-[13px] text-muted-foreground">{t('reassurance')}</p>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
