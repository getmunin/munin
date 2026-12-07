import { describe, expect, it } from 'vitest';
import {
  SPLIT_LIST_MAX,
  SPLIT_LIST_MIN,
  clampSplitWidth,
  keyboardSplitWidth,
  parseStoredSplitWidth,
  splitListMax,
} from './split-width';

describe('clampSplitWidth', () => {
  it('keeps the list between its floor and ceiling on a wide screen', () => {
    expect(clampSplitWidth(100, 1600)).toBe(SPLIT_LIST_MIN);
    expect(clampSplitWidth(900, 1600)).toBe(SPLIT_LIST_MAX);
    expect(clampSplitWidth(412.6, 1600)).toBe(413);
  });

  it('leaves the detail pane room to read on a narrow screen, but never shrinks the list below its floor', () => {
    expect(splitListMax(1000)).toBe(580);
    expect(clampSplitWidth(640, 1000)).toBe(580);
    expect(clampSplitWidth(500, 600)).toBe(SPLIT_LIST_MIN);
  });
});

describe('parseStoredSplitWidth', () => {
  it('accepts a stored width inside the range and rejects anything else', () => {
    expect(parseStoredSplitWidth('420')).toBe(420);
    expect(parseStoredSplitWidth(null)).toBeNull();
    expect(parseStoredSplitWidth('')).toBeNull();
    expect(parseStoredSplitWidth('wide')).toBeNull();
    expect(parseStoredSplitWidth('120')).toBeNull();
    expect(parseStoredSplitWidth('5000')).toBeNull();
  });
});

describe('keyboardSplitWidth', () => {
  it('nudges with the arrows, jumps with shift, and goes to the ends with Home and End', () => {
    expect(keyboardSplitWidth('ArrowRight', false, 400, 1600)).toBe(416);
    expect(keyboardSplitWidth('ArrowLeft', true, 400, 1600)).toBe(336);
    expect(keyboardSplitWidth('Home', false, 400, 1600)).toBe(SPLIT_LIST_MIN);
    expect(keyboardSplitWidth('End', false, 400, 1000)).toBe(580);
    expect(keyboardSplitWidth('Enter', false, 400, 1600)).toBeNull();
  });
});
