import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { SaveThrellSetupBodyT, ThrellSetupDto } from '@getmunin/types';
import { api, ApiError } from '../../../api';
import { useTranslateError } from '../../../i18n/translate-error';
import { useConfirm } from '../../confirm-dialog';
import { toFormError, type FormErrorDetail } from '../../form-error';

export function useSaveThrellSetup() {
  const t = useTranslations('integrations.threll');
  const tWebhook = useTranslations('dashboard.channels.threll.replaceWebhook');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<FormErrorDetail | null>(null);

  async function put(workerId: string, body: SaveThrellSetupBodyT): Promise<ThrellSetupDto> {
    return api<ThrellSetupDto>(`/v1/threll/setups/${encodeURIComponent(workerId)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  async function save(
    workerId: string,
    body: SaveThrellSetupBodyT,
  ): Promise<ThrellSetupDto | null> {
    setSaving(true);
    setError(null);
    try {
      return await put(workerId, body);
    } catch (err) {
      if (!(err instanceof ApiError && err.code === 'webhook_conflict')) {
        setError(toFormError(err, translate(err) || t('saveFailed')));
        return null;
      }
    } finally {
      setSaving(false);
    }
    const replace = await confirm({
      title: tWebhook('title'),
      message: tWebhook('message'),
      confirmLabel: tWebhook('confirm'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    return replace ? save(workerId, { ...body, replaceWebhook: true }) : null;
  }

  return { save, saving, error };
}
