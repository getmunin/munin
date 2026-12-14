import { describe, expect, it } from 'vitest';
import { splitFigure } from './figure';

describe('splitFigure', () => {
  it('separates a unit the locale set apart with a space', () => {
    expect(splitFigure('62 %')).toEqual({ number: '62', unit: '%' });
    expect(splitFigure('0,5 %')).toEqual({ number: '0,5', unit: '%' });
    expect(splitFigure('16 ms')).toEqual({ number: '16', unit: 'ms' });
  });

  it('separates the word units Intl writes for seconds in each locale', () => {
    expect(splitFigure('5,3 sek')).toEqual({ number: '5,3', unit: 'sek' });
    expect(splitFigure('5.3 sec')).toEqual({ number: '5.3', unit: 'sec' });
  });

  it('leaves figures without a spaced unit alone', () => {
    expect(splitFigure('62%')).toEqual({ number: '62%', unit: null });
    expect(splitFigure('—')).toEqual({ number: '—', unit: null });
    expect(splitFigure('1 234')).toEqual({ number: '1 234', unit: null });
  });
});
