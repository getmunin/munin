'use client';

import { createContext, useContext, useEffect } from 'react';

export const DocumentTitleDetailContext = createContext<(detail: string | null) => void>(() => {});

export function useDocumentTitleDetail(detail: string | null | undefined): void {
  const setDetail = useContext(DocumentTitleDetailContext);
  useEffect(() => {
    setDetail(detail ?? null);
    return () => setDetail(null);
  }, [setDetail, detail]);
}

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [title]);
}
