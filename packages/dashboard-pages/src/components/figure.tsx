import type { ReactNode } from 'react';

const TRAILING_UNIT = /^(.*?\d)[\s\u00a0\u202f]+(%|\p{L}+\.?)$/u;

export function splitFigure(value: string): { number: string; unit: string | null } {
  const match = TRAILING_UNIT.exec(value);
  return match ? { number: match[1]!, unit: match[2]! } : { number: value, unit: null };
}

export function Figure({ value }: { value: ReactNode }) {
  if (typeof value !== 'string') return <>{value}</>;
  const { number, unit } = splitFigure(value);
  if (!unit) return <>{value}</>;
  return (
    <>
      {number}
      <span className="ml-[0.15em] font-sans">{unit}</span>
    </>
  );
}
