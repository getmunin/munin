import type { ThrellSetupDto, ThrellToolsDto } from '@getmunin/types';

export type ThrellStepKey = 'vipps' | 'birthDate' | 'returnAddress';

export interface ThrellStep {
  key: ThrellStepKey;
  done: boolean;
}

export function threllSteps(setup: ThrellSetupDto, live: ThrellToolsDto | null): ThrellStep[] {
  const allowed = new Set(setup.chatEmail?.tools ?? []);
  const verifies = live?.tools.some((tool) => tool.needsVerification && allowed.has(tool.name));
  if (!live || !verifies) return [];
  const { connected, birthDate, lastLoginAt } = live.vipps;
  return [
    { key: 'vipps', done: connected },
    ...(connected && birthDate !== 'not_needed'
      ? [{ key: 'birthDate' as const, done: birthDate === 'on' }]
      : []),
    { key: 'returnAddress', done: connected && lastLoginAt !== null },
  ];
}

export function stepsLeft(steps: readonly ThrellStep[]): number {
  return steps.filter((step) => !step.done).length;
}
