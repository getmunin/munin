'use client';

import { useCallback, useState } from 'react';

export function useWidthAtLeast<T extends HTMLElement>(min: number): [(node: T | null) => () => void, boolean] {
  const [wide, setWide] = useState(false);
  const ref = useCallback(
    (node: T | null) => {
      if (!node) return () => undefined;
      const measure = () => setWide(node.clientWidth >= min);
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => observer.disconnect();
    },
    [min],
  );
  return [ref, wide];
}
