import { JourneySpecSchema, journeyNodeEdges, type JourneySpec } from '@getmunin/types';

export interface ReportStep {
  nodeId: string;
  nodeType: string;
  arrived: number;
  waitingNow: number;
  failed: number;
  edges: Record<string, number>;
}

function parseSpec(spec: unknown): JourneySpec | null {
  const parsed = JourneySpecSchema.safeParse(spec);
  return parsed.success ? parsed.data : null;
}

function graphOrder(spec: JourneySpec): string[] {
  const byId = new Map(spec.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const order: string[] = [];
  const queue = [spec.start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    const node = byId.get(id);
    if (!node) continue;
    seen.add(id);
    order.push(id);
    for (const edge of journeyNodeEdges(node)) queue.push(edge.to);
  }
  for (const node of spec.nodes) if (!seen.has(node.id)) order.push(node.id);
  return order;
}

const isTerminal = (type: string) => (type === 'exit' || type === 'goal' ? 1 : 0);

export function orderReportSteps(spec: unknown, steps: ReportStep[]): ReportStep[] {
  const parsed = parseSpec(spec);
  if (!parsed) {
    return [...steps].sort((a, b) => isTerminal(a.nodeType) - isTerminal(b.nodeType) || b.arrived - a.arrived);
  }
  const reported = new Map(steps.map((s) => [s.nodeId, s]));
  const types = new Map(parsed.nodes.map((n) => [n.id, n.type as string]));
  const order = graphOrder(parsed);
  const inGraph = order.map(
    (id) =>
      reported.get(id) ?? { nodeId: id, nodeType: types.get(id)!, arrived: 0, waitingNow: 0, failed: 0, edges: {} },
  );
  const rank = new Map(order.map((id, i) => [id, i]));
  inGraph.sort((a, b) => isTerminal(a.nodeType) - isTerminal(b.nodeType) || rank.get(a.nodeId)! - rank.get(b.nodeId)!);
  const retired = steps.filter((s) => !rank.has(s.nodeId)).sort((a, b) => b.arrived - a.arrived);
  return [...inGraph, ...retired];
}

export function graphCounts(spec: unknown, steps: ReportStep[]): Record<string, number> {
  const parsed = parseSpec(spec);
  const zeros = Object.fromEntries((parsed?.nodes ?? []).map((n) => [n.id, 0]));
  return { ...zeros, ...Object.fromEntries(steps.map((s) => [s.nodeId, s.arrived])) };
}
