'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useOrgHref, usePathname, useRouter } from '../i18n-navigation';
import { ConsolePillTabs } from '../components/console-split';
import { CmsView } from '../components/content/cms-view';
import { KbView } from '../components/content/kb-view';
import { MediaView } from '../components/content/media-view';
import {
  CONTENT_BASE,
  contentPath,
  parseContentRoute,
  type ContentView,
} from '../lib/content-route';
import { useProvideMobileBack } from '../shells/mobile-back';

const SPLIT_BREAKPOINT = '(min-width: 768px)';

export function ContentPage({ selectedId = null }: { selectedId?: string | null }) {
  const t = useTranslations('dashboard.content');
  const router = useRouter();
  const pathname = usePathname();
  const toHref = useOrgHref();
  const route = parseContentRoute(pathname);
  const routeSelectedId = route.id ?? (pathname.startsWith(CONTENT_BASE) ? null : selectedId);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(SPLIT_BREAKPOINT);
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const go = useCallback(
    (path: string, replace = false) => {
      const { pathname: full, search } = window.location;
      const cut = full.indexOf(toHref(CONTENT_BASE));
      const sameView = parseContentRoute(path).view === parseContentRoute(pathname).view;
      const query = sameView ? search : '';
      if (cut < 0) {
        if (replace) router.replace(`${path}${query}`);
        else router.push(`${path}${query}`);
        return;
      }
      const next = `${full.slice(0, cut)}${toHref(path)}${query}`;
      if (replace) window.history.replaceState(null, '', next);
      else window.history.pushState(null, '', next);
    },
    [router, toHref, pathname],
  );

  const goToList = useCallback(() => go(contentPath(route.view)), [go, route.view]);
  const backAction = useMemo(
    () => (routeSelectedId ? { label: t('backToList'), onBack: goToList } : null),
    [routeSelectedId, goToList, t],
  );
  useProvideMobileBack(backAction);

  const tabs = (
    <ConsolePillTabs<ContentView>
      label={t('viewsLabel')}
      value={route.view}
      onChange={(next) => go(contentPath(next))}
      tabs={[
        { value: 'kb', label: t('views.kb') },
        { value: 'cms', label: t('views.cms') },
        { value: 'media', label: t('views.media') },
      ]}
    />
  );

  const View = route.view === 'cms' ? CmsView : route.view === 'media' ? MediaView : KbView;
  return (
    <View
      key={route.view}
      selectedId={routeSelectedId}
      tabs={tabs}
      go={go}
      autoSelect={wide}
    />
  );
}
