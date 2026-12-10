'use client';

import { useTranslations } from 'next-intl';
import { SettingsColumn, SettingsPageHeader } from '../components/settings/scaffold';
import { OperatorBridgesSection } from '../components/integrations/operator-bridges-grid';
import { DataConnectionsSection } from '../components/integrations/connectors-grid';
import { PublishingAccountsSection } from '../components/integrations/publishing-accounts-grid';

export function IntegrationsPage() {
  const t = useTranslations('integrations');

  return (
    <SettingsColumn full>
      <SettingsPageHeader
        eyebrow={t('hero.eyebrow')}
        title={t.rich('hero.title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('hero.lede')}
      />
      <OperatorBridgesSection />
      <PublishingAccountsSection />
      <DataConnectionsSection />
    </SettingsColumn>
  );
}
