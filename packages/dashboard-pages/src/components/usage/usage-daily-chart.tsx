'use client';

import { type KeyboardEvent } from 'react';
import { useFormatter } from 'next-intl';
import { cn } from '@getmunin/ui';
import { axisScale, isWeekend, stackTotals } from '../../lib/usage-breakdown';

export interface UsageChartSeries {
  key: string;
  label: string;
  values: Array<number | null>;
  fillClass: string;
  strokeClass: string;
}

const WIDTH = 1000;
const HEIGHT = 260;
const LEFT = 56;
const RIGHT = 8;
const TOP = 20;
const BOTTOM = 40;

export function UsageChartLegend({ series }: { series: UsageChartSeries[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-mute">
      {series.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 10 10" className="size-2.5 shrink-0">
            <rect width="10" height="10" rx="3" className={s.fillClass} />
          </svg>
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function UsageDailyChart({
  days,
  series,
  mode,
  selectedDay,
  onSelectDay,
  formatValue,
  formatAxis,
  label,
}: {
  days: string[];
  series: UsageChartSeries[];
  mode: 'stack' | 'line';
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
  formatValue: (value: number) => string;
  formatAxis: (value: number) => string;
  label: string;
}) {
  const format = useFormatter();
  const totals = stackTotals(series, days.length);
  const peakValue =
    mode === 'stack'
      ? Math.max(0, ...totals)
      : Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  const { max, step } = axisScale(peakValue);
  const y = (v: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - v / max);
  const slot = (WIDTH - LEFT - RIGHT) / Math.max(days.length, 1);
  const barWidth = Math.min(40, slot * 0.62);
  const labelEvery = days.length > 16 ? Math.ceil(days.length / 10) : 1;
  const showWeekday = days.length <= 16;
  const peakIndex = mode === 'stack' && peakValue > 0 ? totals.indexOf(peakValue) : -1;
  const ticks = [0, 1, 2, 3, 4].map((n) => n * step);

  const asDate = (day: string) => new Date(`${day}T12:00:00.000Z`);
  const longDate = (day: string) =>
    format.dateTime(asDate(day), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

  const pick = (day: string) => onSelectDay(selectedDay === day ? null : day);
  const onKey = (event: KeyboardEvent<SVGGElement>, day: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    pick(day);
  };

  const center = (i: number) => LEFT + slot * i + slot / 2;

  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="group"
        aria-label={label}
        className="block h-auto w-full min-w-[560px] select-none"
      >
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={y(v)}
              y2={y(v)}
              className="stroke-ink/[0.08] dark:stroke-white/[0.11]"
              strokeWidth={1}
            />
            <text
              x={LEFT - 10}
              y={y(v) + 4}
              textAnchor="end"
              className="fill-ink-mute font-mono text-[11px] tabular-nums"
            >
              {formatAxis(v)}
            </text>
          </g>
        ))}

        {days.map((day, i) => {
          const selected = selectedDay === day;
          const dimmed = selectedDay !== null && !selected;
          const tooltip = [
            `${longDate(day)}: ${formatValue(totals[i] ?? 0)}`,
            ...series.map((s) => `${s.label}: ${s.values[i] == null ? '—' : formatValue(s.values[i])}`),
          ].join('\n');
          let acc = 0;
          return (
            <g
              key={day}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={tooltip.replace(/\n/g, ', ')}
              onClick={() => pick(day)}
              onKeyDown={(event) => onKey(event, day)}
              className="group/day cursor-pointer outline-none"
            >
              <title>{tooltip}</title>
              <rect
                x={center(i) - slot / 2 + 2}
                y={TOP - 12}
                width={slot - 4}
                height={HEIGHT - TOP - BOTTOM + 12}
                rx={6}
                className={cn(
                  'fill-transparent group-hover/day:fill-paper-deep group-focus-visible/day:fill-paper-deep group-focus-visible/day:stroke-ring dark:group-hover/day:fill-white/[0.06]',
                  selected && 'fill-paper-deep dark:fill-white/[0.06]',
                )}
                strokeWidth={1.5}
              />
              {mode === 'stack'
                ? series.map((s) => {
                    const v = s.values[i] ?? 0;
                    if (v <= 0) return null;
                    const top = y(acc + v);
                    const height = Math.max(y(acc) - top, 1);
                    acc += v;
                    return (
                      <rect
                        key={s.key}
                        x={center(i) - barWidth / 2}
                        y={top}
                        width={barWidth}
                        height={height}
                        className={cn(s.fillClass, 'transition-opacity duration-fast', dimmed && 'opacity-30')}
                      />
                    );
                  })
                : null}
              {i % labelEvery === 0 ? (
                <text
                  x={center(i)}
                  y={HEIGHT - BOTTOM + 17}
                  textAnchor="middle"
                  className={cn('text-[11px]', isWeekend(day) ? 'fill-ink-mute/70' : 'fill-ink-mute')}
                >
                  {format.dateTime(asDate(day), { day: 'numeric', timeZone: 'UTC' })}
                </text>
              ) : null}
              {showWeekday ? (
                <text
                  x={center(i)}
                  y={HEIGHT - BOTTOM + 31}
                  textAnchor="middle"
                  className="fill-ink-mute/70 text-[11px]"
                >
                  {format.dateTime(asDate(day), { weekday: 'short', timeZone: 'UTC' })}
                </text>
              ) : null}
            </g>
          );
        })}

        {mode === 'line'
          ? series.map((s) => {
              const points = s.values
                .map((v, i) => (v == null ? null : `${center(i).toFixed(1)},${y(v).toFixed(1)}`))
                .filter((p): p is string => p !== null);
              return (
                <g key={s.key} className="pointer-events-none">
                  <polyline
                    points={points.join(' ')}
                    fill="none"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className={s.strokeClass}
                  />
                  {s.values.map((v, i) =>
                    v == null ? null : (
                      <circle
                        key={days[i]}
                        cx={center(i)}
                        cy={y(v)}
                        r={selectedDay === days[i] ? 4.5 : 3}
                        className={s.fillClass}
                      />
                    ),
                  )}
                </g>
              );
            })
          : null}

        {peakIndex >= 0 ? (
          <text
            x={center(peakIndex)}
            y={y(peakValue) - 6}
            textAnchor="middle"
            className="pointer-events-none fill-ink-soft font-mono text-[11px] tabular-nums"
          >
            {formatValue(peakValue)}
          </text>
        ) : null}
      </svg>
    </div>
  );
}
