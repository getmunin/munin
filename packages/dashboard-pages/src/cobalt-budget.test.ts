import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('.', import.meta.url));

const COBALT = /(?<![\w:/-])(?:dark:)?(?:text|bg|fill|stroke|border)-cobalt(?:-soft|-deep|-tint)?\b/g;

const ALLOWED: Record<string, number> = {
  'components/agent-config/provider-card.tsx': 5,
  'components/console-filters.tsx': 6,
  'components/contacts/contact-row.tsx': 2,
  'components/content/cms-group-row.tsx': 2,
  'components/content/media-view.tsx': 1,
  'components/content/version-history.tsx': 2,
  'components/dashboard/conversation-pane.tsx': 4,
  'components/dashboard/queue-panes/cms.tsx': 9,
  'components/dashboard/queue-panes/kb.tsx': 1,
  'components/dashboard/queue-panes/outreach.tsx': 1,
  'components/dashboard/queue-panes/shared.tsx': 6,
  'components/dashboard/queue-panes/social.tsx': 2,
  'components/dashboard/queue-row.tsx': 2,
  'components/dashboard/review-crm-pane.tsx': 2,
  'components/dashboard/review-decided-content.tsx': 4,
  'components/dashboard/review-decided-pane.tsx': 2,
  'components/dashboard/review-decision-notice.tsx': 3,
  'components/dashboard/review-outreach-pane.tsx': 4,
  'components/dashboard/sent-email-card.tsx': 2,
  'components/dashboard/spark.tsx': 2,
  'components/integrations/publishing-accounts-grid.tsx': 6,
  'components/integrations/setup-dialog-kit.tsx': 4,
  'components/integrations/teams-bridge-card.tsx': 4,
  'components/journeys/journey-graph.tsx': 2,
  'components/settings/scaffold.tsx': 6,
  'pages/agent-setup-wizard.tsx': 2,
  'pages/automation.tsx': 7,
  'pages/channels.tsx': 2,
  'pages/oauth-consent.tsx': 10,
  'shells/console-shell.tsx': 2,
};

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.isFile() && entry.name.endsWith('.tsx') && !entry.name.includes('.test.') ? [path] : [];
  });
}

describe('brand blue budget', () => {
  it('keeps cobalt to links, focus and selection by holding each file to its reviewed count', () => {
    const counts: Record<string, number> = {};
    for (const path of sources(SRC)) {
      const found = readFileSync(path, 'utf8').match(COBALT)?.length ?? 0;
      if (found > 0) counts[path.slice(SRC.length).split('\\').join('/')] = found;
    }
    expect(counts).toEqual(ALLOWED);
  });
});
