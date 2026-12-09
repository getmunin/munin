'use client';

import { useTranslations } from 'next-intl';

export function ReadOnlyHint() {
  const t = useTranslations('dashboard.content');
  return (
    <p className="border-t border-rule-soft px-5 py-4 text-[13px] text-ink-mute md:px-7 dark:border-rule-on-dark">
      {t('readOnlyHint')}
    </p>
  );
}

export function useEditorName() {
  const t = useTranslations('dashboard.content.editor');
  return (editor: { type: 'agent' | 'user'; name: string | null } | undefined) =>
    editor?.type === 'user' ? (editor.name ?? t('person')) : t('agent');
}
