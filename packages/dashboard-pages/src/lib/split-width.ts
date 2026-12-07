export const SPLIT_LIST_MIN = 280;
export const SPLIT_LIST_MAX = 640;
export const SPLIT_DETAIL_MIN = 420;
export const SPLIT_KEY_STEP = 16;
export const SPLIT_KEY_STEP_LARGE = 64;
export const SPLIT_STORAGE_KEY = 'munin.console.listWidth';

export function splitListMax(containerWidth: number): number {
  return Math.max(SPLIT_LIST_MIN, Math.min(SPLIT_LIST_MAX, containerWidth - SPLIT_DETAIL_MIN));
}

export function clampSplitWidth(width: number, containerWidth: number): number {
  return Math.round(Math.min(splitListMax(containerWidth), Math.max(SPLIT_LIST_MIN, width)));
}

export function parseStoredSplitWidth(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const width = Number(raw);
  if (!Number.isFinite(width) || width < SPLIT_LIST_MIN || width > SPLIT_LIST_MAX) return null;
  return Math.round(width);
}

export function keyboardSplitWidth(
  key: string,
  shift: boolean,
  current: number,
  containerWidth: number,
): number | null {
  const step = shift ? SPLIT_KEY_STEP_LARGE : SPLIT_KEY_STEP;
  switch (key) {
    case 'ArrowLeft':
      return clampSplitWidth(current - step, containerWidth);
    case 'ArrowRight':
      return clampSplitWidth(current + step, containerWidth);
    case 'Home':
      return SPLIT_LIST_MIN;
    case 'End':
      return splitListMax(containerWidth);
    default:
      return null;
  }
}
