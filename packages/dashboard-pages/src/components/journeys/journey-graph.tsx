'use client';

import { journeyNodeEdges, JourneySpecSchema, type JourneyNode } from '@getmunin/types';
import { useFormatter, useTranslations } from 'next-intl';
import { useLayoutEffect, useRef } from 'react';
import {
  CircleStop,
  Clock,
  CornerDownLeft,
  GitBranch,
  Hourglass,
  Mail,
  MessageSquare,
  Phone,
  Route,
  Sparkles,
  Split,
  Target,
  UserCheck,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@getmunin/ui';
import {
  capitalize,
  classifyEdgeLabel,
  DURATION_UNITS,
  fieldName,
  humanize,
  parseIsoDuration,
} from './journey-labels';

const NODE_W = 256;
const NODE_H = 64;
const GAP_X = 48;
const GAP_Y = 52;
const PAD = 32;
const BACK_MARGIN = 112;
const ICON_BOX = 36;
const TEXT_X = 60;
const TITLE_CHARS = 26;

export interface LaidOutNode {
  node: JourneyNode;
  x: number;
  y: number;
}

export interface LaidOutEdge {
  from: string;
  to: string;
  label: string;
  back: boolean;
}

export interface JourneyLayout {
  nodes: LaidOutNode[];
  edges: LaidOutEdge[];
  width: number;
  height: number;
}

export function layoutJourney(spec: unknown): JourneyLayout | null {
  const parsed = JourneySpecSchema.safeParse(spec);
  if (!parsed.success) return null;
  const { nodes, start } = parsed.data;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const backEdges = new Set<string>();
  const state = new Map<string, 'open' | 'done'>();
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const edge of journeyNodeEdges(byId.get(id)!)) {
      if (!byId.has(edge.to)) continue;
      const seen = state.get(edge.to);
      if (seen === 'open') backEdges.add(`${id}|${edge.label}`);
      else if (!seen) visit(edge.to);
    }
    state.set(id, 'done');
  };
  if (byId.has(start)) visit(start);
  const reachable = new Set(state.keys());
  for (const n of nodes) if (!state.has(n.id)) visit(n.id);

  const depth = new Map<string, number>();
  const depthOf = (id: string, trail: Set<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    let d = 0;
    for (const parent of nodes) {
      for (const edge of journeyNodeEdges(parent)) {
        if (edge.to !== id || backEdges.has(`${parent.id}|${edge.label}`) || trail.has(parent.id)) continue;
        d = Math.max(d, depthOf(parent.id, new Set([...trail, id])) + 1);
      }
    }
    depth.set(id, d);
    return d;
  };
  for (const n of nodes) depthOf(n.id, new Set());
  if (byId.has(start)) depth.set(start, 0);
  const lastReachable = Math.max(0, ...[...reachable].map((id) => depth.get(id)!));
  for (const n of nodes) {
    if (!reachable.has(n.id)) depth.set(n.id, lastReachable + 1 + depth.get(n.id)!);
  }

  const layers = new Map<number, JourneyNode[]>();
  for (const n of nodes) {
    const d = depth.get(n.id)!;
    layers.set(d, [...(layers.get(d) ?? []), n]);
  }
  const widest = Math.max(...[...layers.values()].map((l) => l.length));
  const width = PAD * 2 + widest * NODE_W + (widest - 1) * GAP_X + BACK_MARGIN;
  const laidOut: LaidOutNode[] = [];
  for (const [d, layer] of [...layers.entries()].sort((a, b) => a[0] - b[0])) {
    const rowWidth = layer.length * NODE_W + (layer.length - 1) * GAP_X;
    const offset = (width - BACK_MARGIN - rowWidth) / 2;
    layer.forEach((node, i) => {
      laidOut.push({ node, x: offset + i * (NODE_W + GAP_X), y: PAD + d * (NODE_H + GAP_Y) });
    });
  }
  const edges: LaidOutEdge[] = [];
  for (const n of nodes) {
    for (const edge of journeyNodeEdges(n)) {
      if (!byId.has(edge.to)) continue;
      edges.push({ from: n.id, to: edge.to, label: edge.label, back: backEdges.has(`${n.id}|${edge.label}`) });
    }
  }
  const height = PAD * 2 + (Math.max(...depth.values()) + 1) * (NODE_H + GAP_Y) - GAP_Y;
  return { nodes: laidOut, edges, width, height };
}

export function useJourneyLabels() {
  const t = useTranslations('dashboard.journeys.graph');
  const tJourneys = useTranslations('dashboard.journeys');
  const format = useFormatter();
  const duration = (iso: string): string => {
    const parts = parseIsoDuration(iso);
    if (!parts) return iso;
    const words = DURATION_UNITS.filter((unit) => parts[unit] > 0).map((unit) =>
      t(`unit.${unit}`, { count: parts[unit] }),
    );
    return words.length > 0 ? format.list(words, { type: 'conjunction' }) : iso;
  };
  const labels: GraphLabels = {
    type: (type) => (t.has(`type.${type}`) ? t(`type.${type}` as never) : humanize(type)),
    sms: t('sms'),
    chat: t('chat'),
    call: t('call'),
    decide: (count) => t('decide', { count }),
    enrich: (fields) => t('enrich', { fields }),
    approve: (title) => t('approve', { title }),
    run: (journey) => t('run', { journey }),
    enter: (journey) => t('enter', { journey }),
    wait: (iso) => t('wait', { duration: duration(iso) }),
    waitUntil: (iso) => {
      const date = new Date(iso);
      return t('waitUntil', {
        date: Number.isNaN(date.getTime())
          ? iso
          : format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' }),
      });
    },
    waitUntilField: (field) => t('waitUntil', { date: fieldName(field) }),
    action: (action, params) => {
      const key = action.replace('.', '_');
      const tag = typeof params.tag === 'string' ? params.tag : null;
      if (tag && (key === 'crm_add_tag' || key === 'crm_remove_tag')) {
        return t(`actionTag.${key}`, { tag });
      }
      return t.has(`action.${key}`) ? t(`action.${key}` as never) : humanize(action);
    },
    exit: (reason) =>
      capitalize(
        tJourneys.has(`exitReason.${reason}`) ? tJourneys(`exitReason.${reason}` as never) : humanize(reason),
      ),
    event: (event) => capitalize(humanize(event)),
  };
  const edgeText = (label: string): string | null => {
    const kind = classifyEdgeLabel(label);
    if (kind.kind === 'hidden') return null;
    if (kind.kind === 'known') return t(`edge.${kind.key}`);
    if (kind.kind === 'rule') return t('edge.rule', { n: kind.n });
    const outcome = kind.text.replace(/\s+/g, '_').toLowerCase();
    return t.has(`outcome.${outcome}`) ? t(`outcome.${outcome}` as never) : kind.text;
  };
  const edgeName = (label: string): string =>
    edgeText(label) ?? (label === 'jump' ? t('edge.jump') : t('edge.next'));
  const stepName = (node: JourneyNode): string => node.label ?? nodeTitle(node, labels);
  return { labels, edgeText, edgeName, stepName };
}

export function JourneyGraph({
  spec,
  counts,
  highlight,
  emptyLabel,
  onSelect,
  errorIds,
}: {
  spec: unknown;
  counts?: Record<string, number>;
  highlight?: string | null;
  emptyLabel: string;
  onSelect?: (nodeId: string) => void;
  errorIds?: ReadonlySet<string>;
}) {
  const t = useTranslations('dashboard.journeys.graph');
  const { labels, edgeText } = useJourneyLabels();
  const layout = layoutJourney(spec);
  const scroller = useRef<HTMLDivElement>(null);
  const entry = layout?.nodes.reduce((top, n) => (n.y < top.y ? n : top), layout.nodes[0]!);
  const entryCenter = entry ? entry.x + NODE_W / 2 : null;
  const layoutWidth = layout?.width ?? 0;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || entryCenter === null || el.scrollWidth <= el.clientWidth) return;
    const svgLeft = Math.max(0, (el.scrollWidth - layoutWidth) / 2);
    el.scrollLeft = svgLeft + entryCenter - el.clientWidth / 2;
  }, [entryCenter, layoutWidth]);
  if (!layout) {
    return <p className="text-[13px] text-ink-mute">{emptyLabel}</p>;
  }
  const at = new Map(layout.nodes.map((n) => [n.node.id, n]));
  return (
    <div ref={scroller} className="overflow-x-auto rounded-panel bg-paper-deep dark:bg-secondary">
      <svg
        width={layout.width}
        height={layout.height}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role={onSelect ? 'group' : 'img'}
        aria-label={t('ariaLabel', { count: layout.nodes.length })}
        className="mx-auto block"
      >
        <defs>
          <marker id="journey-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" className="fill-ink-mute" />
          </marker>
        </defs>
        {layout.edges.map((edge, i) => {
          const from = at.get(edge.from)!;
          const to = at.get(edge.to)!;
          const x1 = from.x + NODE_W / 2;
          const y1 = from.y + NODE_H;
          const x2 = to.x + NODE_W / 2;
          const y2 = edge.back ? to.y + NODE_H : to.y;
          const path = edge.back
            ? `M${from.x + NODE_W},${from.y + NODE_H / 2} C${from.x + NODE_W + 72},${from.y + NODE_H / 2} ${to.x + NODE_W + 72},${to.y + NODE_H / 2} ${to.x + NODE_W},${to.y + NODE_H / 2}`
            : `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;
          const text = edgeText(edge.label);
          return (
            <g key={`${edge.from}-${edge.label}-${i}`}>
              <path
                d={path}
                fill="none"
                strokeWidth={1.25}
                strokeDasharray={edge.back ? '4 3' : undefined}
                markerEnd="url(#journey-arrow)"
                className="stroke-ink-mute"
              />
              {text !== null && (() => {
                const width = labelWidth(text);
                const lx = edge.back ? from.x + NODE_W + 10 : (x1 + x2) / 2 - width / 2;
                const midY = Math.abs(x1 - x2) < 1 ? Math.min((y1 + y2) / 2, y1 + GAP_Y / 2) : (y1 + y2) / 2;
                const ly = edge.back ? from.y + NODE_H / 2 - 8 : midY + 4;
                return (
                  <>
                    <rect
                      x={lx - 6}
                      y={ly - 13}
                      width={width + 12}
                      height={18}
                      rx={9}
                      className="fill-paper-deep dark:fill-secondary"
                    />
                    <text x={lx} y={ly} className="fill-ink-mute text-[13px]">
                      {text}
                    </text>
                  </>
                );
              })()}
            </g>
          );
        })}
        {layout.nodes.map(({ node, x, y }) => {
          const count = counts?.[node.id];
          const failing = errorIds?.has(node.id) ?? false;
          const Icon = nodeIcon(node);
          const iconY = (NODE_H - ICON_BOX) / 2;
          return (
            <g
              key={node.id}
              transform={`translate(${x},${y})`}
              data-node-id={node.id}
              className={onSelect ? 'group cursor-pointer' : undefined}
              role={onSelect ? 'button' : undefined}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={onSelect ? node.id : undefined}
              onClick={onSelect ? () => onSelect(node.id) : undefined}
              onKeyDown={
                onSelect
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelect(node.id);
                      }
                    }
                  : undefined
              }
            >
              <rect
                width={NODE_W}
                height={NODE_H}
                rx={14}
                strokeWidth={highlight === node.id || failing ? 2 : 1}
                className={cn(
                  'fill-paper transition-colors duration-fast ease-munin dark:fill-card',
                  highlight === node.id
                    ? 'stroke-cobalt dark:stroke-cobalt-soft'
                    : failing
                      ? 'stroke-destructive'
                      : cn(
                          'stroke-rule-soft dark:stroke-rule-on-dark',
                          onSelect && 'group-hover:stroke-ink-mute',
                        ),
                )}
              />
              <rect
                x={12}
                y={iconY}
                width={ICON_BOX}
                height={ICON_BOX}
                rx={10}
                className={failing ? 'fill-destructive/10' : 'fill-paper-deep dark:fill-secondary'}
              />
              <Icon
                x={12 + (ICON_BOX - 18) / 2}
                y={iconY + (ICON_BOX - 18) / 2}
                width={18}
                height={18}
                strokeWidth={1.75}
                aria-hidden
                className={failing ? 'text-destructive' : 'text-ink dark:text-foreground'}
              />
              <text x={TEXT_X} y={27} className="fill-ink-mute text-[13px]">
                {capitalize(labels.type(node.type))}
              </text>
              <text x={TEXT_X} y={47} className="fill-ink text-[14.5px] font-medium dark:fill-foreground">
                <title>{node.label ?? nodeTitle(node, labels)}</title>
                {truncate(node.label ?? nodeTitle(node, labels), TITLE_CHARS)}
              </text>
              {count !== undefined && (
                <text
                  x={NODE_W - 14}
                  y={27}
                  textAnchor="end"
                  aria-label={t('count', { count })}
                  className={cn(
                    'text-[13px] tabular-nums',
                    count === 0 ? 'fill-ink-mute' : 'fill-ink-soft font-medium dark:fill-foreground/80',
                  )}
                >
                  <title>{t('count', { count })}</title>
                  {t('countShort', { count })}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface GraphLabels {
  type: (type: string) => string;
  sms: string;
  chat: string;
  call: string;
  decide: (count: number) => string;
  enrich: (fields: string) => string;
  approve: (title: string) => string;
  run: (journey: string) => string;
  enter: (journey: string) => string;
  wait: (iso: string) => string;
  waitUntil: (iso: string) => string;
  waitUntilField: (field: string) => string;
  action: (action: string, params: Record<string, unknown>) => string;
  exit: (reason: string) => string;
  event: (event: string) => string;
}

const TYPE_ICONS: Record<string, LucideIcon> = {
  wait: Clock,
  wait_for: Hourglass,
  branch: GitBranch,
  split: Split,
  goal: Target,
  jump: CornerDownLeft,
  exit: CircleStop,
  action: Zap,
  agent: Sparkles,
  approval: UserCheck,
  sub_journey: Route,
};

function nodeIcon(node: JourneyNode): LucideIcon {
  if (node.type === 'message') {
    if (node.channel === 'voice') return Phone;
    if (node.channel === 'sms' || node.channel === 'chat') return MessageSquare;
    return Mail;
  }
  return TYPE_ICONS[node.type] ?? Zap;
}

function nodeTitle(node: JourneyNode, labels: GraphLabels): string {
  switch (node.type) {
    case 'message': {
      const mark = node.draftBy === 'agent' ? '✎ ' : '';
      const body = node.content.body.length > 40 ? `${node.content.body.slice(0, 39)}…` : node.content.body;
      if (node.channel === 'sms') return `${mark}${labels.sms} · ${body}`;
      if (node.channel === 'chat') return `${mark}${labels.chat} · ${body}`;
      if (node.channel === 'voice') return `${mark}${labels.call} · ${body}`;
      const subject = node.content.subject ?? node.id;
      return node.draftBy === 'agent' ? `✎ ${subject}` : subject;
    }
    case 'action':
      return labels.action(node.action, node.params);
    case 'wait':
      if (node.duration) return labels.wait(node.duration);
      if (node.until) return labels.waitUntil(node.until);
      if (node.untilField) return labels.waitUntilField(node.untilField.field);
      return node.id;
    case 'wait_for':
      return labels.event(node.event);
    case 'exit':
      return labels.exit(node.reason);
    case 'goal':
      return node.name;
    case 'agent':
      return node.mode === 'decide'
        ? labels.decide(Object.keys(node.edges ?? {}).length)
        : labels.enrich((node.fields ?? []).map((f) => f.key).join(', '));
    case 'approval':
      return labels.approve(node.title);
    case 'sub_journey':
      return node.await ? labels.run(node.journeyId) : labels.enter(node.journeyId);
    default:
      return humanize(node.id);
  }
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function labelWidth(label: string): number {
  return label.length * 6.8;
}
