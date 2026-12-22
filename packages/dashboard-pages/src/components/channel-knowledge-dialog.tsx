'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@getmunin/ui';
import { dialogButtonClass, dialogFooterClass } from '../lib/dialog-style';
import {
  ChannelKnowledgePanel,
  useChannelKnowledge,
  type ChannelSources,
} from './channel-knowledge';
import { FormError, type FormErrorDetail } from './form-error';

export function ChannelKnowledgeDialog({
  channel,
  kind,
  sources,
  onClose,
  onSaved,
}: {
  channel: { id: string; name: string };
  kind: string;
  sources: ChannelSources | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.channels.knowledge');
  const tCommon = useTranslations('common');
  const [initial] = useState(sources);
  const knowledge = useChannelKnowledge(true, initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<FormErrorDetail | null>(null);

  async function submit() {
    setSaving(true);
    const failure = await knowledge.commit(channel.id);
    setSaving(false);
    setError(failure);
    if (failure) return;
    onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <p className="text-[13px] font-medium text-ink-mute">
            {t('eyebrow', { kind, name: channel.name })}
          </p>
          <DialogTitle>{t('tabKnowledge')}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <ChannelKnowledgePanel knowledge={knowledge} channelName={channel.name} />
          {error ? <FormError detail={error} pinned /> : null}
          <DialogFooter className={dialogFooterClass}>
            <Button type="button" variant="outline" className={dialogButtonClass} onClick={onClose}>
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={saving}
              pending={saving}
            >
              {tCommon('saveChanges')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
