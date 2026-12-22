import { describe, expect, it } from 'vitest';
import type { ThrellSetupDto, ThrellToolsDto } from '@getmunin/types';
import { stepsLeft, threllSteps } from './threll-steps';

const setup: ThrellSetupDto = {
  id: 'wrk_nora',
  name: 'Nora',
  accountName: 'Acme',
  phone: { channelId: 'cch_1', active: true },
  chatEmail: { connectionId: 'cnc_1', tools: ['cases__find_mine'], lastTestError: null },
};

function live(vipps: Partial<ThrellToolsDto['vipps']>): ThrellToolsDto {
  return {
    tools: [
      { name: 'cases__find_mine', title: '', description: null, readOnly: true, needsVerification: true },
      { name: 'calendar__find', title: '', description: null, readOnly: true, needsVerification: false },
    ],
    vipps: {
      connected: true,
      birthDate: 'on',
      callbackUrl: 'https://threll.example.com/verify/callback',
      lastLoginAt: null,
      ...vipps,
    },
    links: { integrations: 'https://threll.example.com', vipps: 'https://threll.example.com' },
  };
}

describe('threllSteps', () => {
  it('asks for Vipps before anything that depends on it', () => {
    const steps = threllSteps(setup, live({ connected: false, birthDate: 'off' }));
    expect(steps).toEqual([
      { key: 'vipps', done: false },
      { key: 'returnAddress', done: false },
    ]);
  });

  it('counts the return address as done once a customer has verified', () => {
    expect(stepsLeft(threllSteps(setup, live({})))).toBe(1);
    expect(stepsLeft(threllSteps(setup, live({ lastLoginAt: '2026-01-01T00:00:00Z' })))).toBe(0);
  });

  it('leaves out the date of birth when no tool needs it', () => {
    const keys = threllSteps(setup, live({ birthDate: 'not_needed' })).map((step) => step.key);
    expect(keys).toEqual(['vipps', 'returnAddress']);
  });

  it('has nothing to do when customers only use tools that need no verification', () => {
    const chatEmail = { ...setup.chatEmail!, tools: ['calendar__find'] };
    expect(threllSteps({ ...setup, chatEmail }, live({ connected: false }))).toEqual([]);
    expect(threllSteps({ ...setup, chatEmail: null }, live({ connected: false }))).toEqual([]);
  });
});
