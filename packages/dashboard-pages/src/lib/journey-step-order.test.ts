import { describe, expect, it } from 'vitest';
import { graphCounts, orderReportSteps, type ReportStep } from './journey-step-order';

const spec = {
  entry: { trigger: { type: 'manual' } },
  start: 'decide',
  nodes: [
    {
      id: 'decide',
      type: 'branch',
      rules: [{ if: { tag: 'qualified' }, next: 'tag' }],
      default: 'thanks',
    },
    { id: 'tag', type: 'jump', to: 'done' },
    { id: 'thanks', type: 'message', channel: 'email', content: { subject: 'Hei', body: 'Takk!' }, next: 'done' },
    { id: 'done', type: 'exit' },
  ],
};

const step = (nodeId: string, nodeType: string, arrived: number): ReportStep => ({
  nodeId,
  nodeType,
  arrived,
  waitingNow: 0,
  failed: 0,
  edges: {},
});

describe('orderReportSteps', () => {
  it('follows the graph from its start, keeps steps nobody reached as zero rows, and ends on exits', () => {
    const ordered = orderReportSteps(spec, [step('done', 'exit', 7), step('thanks', 'message', 7), step('decide', 'branch', 7)]);
    expect(ordered.map((s) => [s.nodeId, s.arrived])).toEqual([
      ['decide', 7],
      ['tag', 0],
      ['thanks', 7],
      ['done', 7],
    ]);
  });

  it('lists steps from an older version after the current graph, busiest first', () => {
    const ordered = orderReportSteps(spec, [step('old_a', 'message', 1), step('old_b', 'message', 4), step('decide', 'branch', 5)]);
    expect(ordered.map((s) => s.nodeId).slice(-2)).toEqual(['old_b', 'old_a']);
  });

  it('falls back to busiest first with exits last when the spec does not parse', () => {
    const ordered = orderReportSteps({ start: 'x' }, [step('done', 'exit', 9), step('a', 'message', 2), step('b', 'message', 5)]);
    expect(ordered.map((s) => s.nodeId)).toEqual(['b', 'a', 'done']);
  });
});

describe('graphCounts', () => {
  it('gives every node in the graph a count, zero where nobody arrived', () => {
    expect(graphCounts(spec, [step('decide', 'branch', 3)])).toEqual({ decide: 3, tag: 0, thanks: 0, done: 0 });
  });
});
