import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as core from '@getmunin/core';
import { AgentModelsService, normalizeProviderModels, readModelLabel, readSupportsVision, normalizeProviderOfferings } from './models.service.ts';
import type { AgentConfigRepository, AgentConfigRow } from './config.repository.ts';

const baseRow: AgentConfigRow = {
  id: 'singleton',
  fastModel: 'anthropic/claude-haiku-4.5',
  smartModel: null,
  providerBaseUrl: 'https://provider.example/v1',
  providerApiKeySet: true,
  maxHistoryChars: 32_000,
  maxToolIterations: 8,
  debounceMs: 500,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function makeRepo(overrides: { apiKey?: string | null; row?: AgentConfigRow } = {}): AgentConfigRepository {
  const row = overrides.row ?? baseRow;
  const apiKey = 'apiKey' in overrides ? overrides.apiKey : 'sk-test';
  return {
    resolveCurrentId: () => row.id,
    resolveOrgId: (id: string) => Promise.resolve(id),
    read: vi.fn().mockResolvedValue(row),
    update: vi.fn().mockResolvedValue(row),
    listProvisionedIds: vi.fn().mockResolvedValue([]),
    readDecryptedProviderKey: vi.fn().mockResolvedValue(apiKey),
  };
}

function mockSafeFetch(response: { status: number; body?: unknown }): ReturnType<typeof vi.fn> {
  const fn = vi.fn().mockResolvedValue({
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    json: () => Promise.resolve(response.body),
  });
  vi.spyOn(core, 'safeFetch').mockImplementation(fn);
  return fn;
}

describe('AgentModelsService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns supported:false when no provider key is stored', async () => {
    const repo = makeRepo({ apiKey: null });
    const svc = new AgentModelsService(repo);
    const result = await svc.listForCurrentActor();
    expect(result.supported).toBe(false);
    expect(result.models).toEqual([]);
  });

  it('shares one time-limited provider request between simultaneous lookups', async () => {
    const fetchMock = mockSafeFetch({ status: 200, body: { data: [{ id: 'm-1' }] } });
    const svc = new AgentModelsService(makeRepo());
    const results = await Promise.all([svc.listForCurrentActor(), svc.listForCurrentActor()]);
    expect(results.map((r) => r.models[0]?.id)).toEqual(['m-1', 'm-1']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0]![1] as { signal?: AbortSignal };
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('serves the built-in model list when the org has no key of its own', async () => {
    const repo = makeRepo({ apiKey: null });
    const svc = new AgentModelsService(repo, ['gpt-oss-120b', 'gemma-4-26b-a4b-it']);
    const result = await svc.listForCurrentActor();
    expect(result.supported).toBe(true);
    expect(result.models.map((m) => m.id)).toEqual(['gpt-oss-120b', 'gemma-4-26b-a4b-it']);
  });

  it('publishes a host-declared label for a built-in model', async () => {
    const repo = makeRepo({ apiKey: null });
    const svc = new AgentModelsService(repo, [
      { id: 'gpt-oss-120b', label: 'GPT-OSS 120B' },
      'gemma-4-26b-a4b-it',
    ]);
    const result = await svc.listForCurrentActor();
    expect(result.models.map((m) => [m.id, m.label])).toEqual([
      ['gpt-oss-120b', 'GPT-OSS 120B'],
      ['gemma-4-26b-a4b-it', null],
    ]);
  });

  it('prefers the org provider over the built-in list once a key is stored', async () => {
    mockSafeFetch({ status: 200, body: { data: [{ id: 'anthropic/claude-opus-5' }] } });
    const repo = makeRepo({ apiKey: 'sk-test' });
    const svc = new AgentModelsService(repo, ['gpt-oss-120b']);
    const result = await svc.listForCurrentActor();
    expect(result.models.map((m) => m.id)).toEqual(['anthropic/claude-opus-5']);
  });

  it('parses OpenRouter-shaped responses with context_length and pricing', async () => {
    mockSafeFetch({
      status: 200,
      body: {
        data: [
          {
            id: 'anthropic/claude-haiku-4.5',
            context_length: 200_000,
            pricing: { prompt: '0.000001', completion: '0.000005' },
          },
          {
            id: 'anthropic/claude-sonnet-4-6',
            context_length: 200_000,
            pricing: { prompt: '0.000003', completion: '0.000015' },
          },
        ],
      },
    });
    const svc = new AgentModelsService(makeRepo());
    const result = await svc.listForCurrentActor();
    expect(result.supported).toBe(true);
    expect(result.models).toHaveLength(2);
    expect(result.models[0]).toEqual({
      id: 'anthropic/claude-haiku-4.5',
      label: null,
      contextLength: 200_000,
      promptCostPerMillion: 1,
      completionCostPerMillion: 5,
      supportsVision: null,
    });
    expect(result.models[1]?.promptCostPerMillion).toBe(3);
  });

  it('handles entries without pricing or context_length (raw OpenAI shape)', async () => {
    mockSafeFetch({
      status: 200,
      body: {
        data: [
          { id: 'gpt-4o-mini', object: 'model', created: 0, owned_by: 'openai' },
        ],
      },
    });
    const svc = new AgentModelsService(makeRepo());
    const result = await svc.listForCurrentActor();
    expect(result.supported).toBe(true);
    expect(result.models[0]).toEqual({
      id: 'gpt-4o-mini',
      label: null,
      contextLength: null,
      promptCostPerMillion: null,
      completionCostPerMillion: null,
      supportsVision: null,
    });
  });

  it('returns supported:false when the provider returns 404', async () => {
    mockSafeFetch({ status: 404 });
    const svc = new AgentModelsService(makeRepo());
    const result = await svc.listForCurrentActor();
    expect(result.supported).toBe(false);
    expect(result.models).toEqual([]);
  });

  it('returns supported:false when the body is not the expected shape', async () => {
    mockSafeFetch({ status: 200, body: { unexpected: 'shape' } });
    const svc = new AgentModelsService(makeRepo());
    const result = await svc.listForCurrentActor();
    expect(result.supported).toBe(false);
  });

  it('caches the response for the same (id, baseUrl) pair', async () => {
    const fetchMock = mockSafeFetch({ status: 200, body: { data: [{ id: 'm-1' }] } });
    const svc = new AgentModelsService(makeRepo());
    await svc.listForCurrentActor();
    await svc.listForCurrentActor();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refetches after invalidate so a rotated key cannot read a stale list', async () => {
    const fetchMock = mockSafeFetch({ status: 200, body: { data: [{ id: 'm-1' }] } });
    const svc = new AgentModelsService(makeRepo());
    await svc.listForCurrentActor();
    svc.invalidate('singleton');
    await svc.listForCurrentActor();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('leaves other ids cached when one id is invalidated', async () => {
    const fetchMock = mockSafeFetch({ status: 200, body: { data: [{ id: 'm-1' }] } });
    const svc = new AgentModelsService(makeRepo());
    await svc.listForCurrentActor();
    svc.invalidate('other-org');
    await svc.listForCurrentActor();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('strips trailing slashes from the base URL before appending /models', async () => {
    const fetchMock = mockSafeFetch({ status: 200, body: { data: [] } });
    const repo = makeRepo({
      row: { ...baseRow, providerBaseUrl: 'https://provider.example/v1//' },
    });
    const svc = new AgentModelsService(repo);
    await svc.listForCurrentActor();
    const calledUrl: unknown = fetchMock.mock.calls[0]?.[0];
    expect(calledUrl).toBe('https://provider.example/v1/models');
  });

  it('uses Bearer auth for OAI-compat providers', async () => {
    const fetchMock = mockSafeFetch({ status: 200, body: { data: [] } });
    const svc = new AgentModelsService(makeRepo({ apiKey: 'sk-or-test' }));
    await svc.listForCurrentActor();
    const call = fetchMock.mock.calls[0] as [unknown, { headers: Record<string, string> }];
    const init = call[1];
    expect(init.headers.authorization).toBe('Bearer sk-or-test');
    expect(init.headers['x-api-key']).toBeUndefined();
  });

  it('uses x-api-key + anthropic-version on api.anthropic.com', async () => {
    const fetchMock = mockSafeFetch({ status: 200, body: { data: [] } });
    const repo = makeRepo({
      apiKey: 'sk-ant-test',
      row: { ...baseRow, providerBaseUrl: 'https://api.anthropic.com/v1' },
    });
    const svc = new AgentModelsService(repo);
    await svc.listForCurrentActor();
    const call = fetchMock.mock.calls[0] as [unknown, { headers: Record<string, string> }];
    const init = call[1];
    expect(init.headers['x-api-key']).toBe('sk-ant-test');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');
    expect(init.headers.authorization).toBeUndefined();
  });
});

describe('normalizeProviderModels', () => {
  it('is empty when nothing is configured', () => {
    expect(normalizeProviderModels(undefined)).toEqual([]);
  });

  it('trims, drops blanks and keeps the configured order without duplicates', () => {
    expect(
      normalizeProviderModels([' gpt-oss-120b ', '', '  ', 'gemma-4-26b-a4b-it', 'gpt-oss-120b']),
    ).toEqual(['gpt-oss-120b', 'gemma-4-26b-a4b-it']);
  });
});

describe('readSupportsVision', () => {
  it('reads image support from an OpenRouter-shaped entry', () => {
    expect(
      readSupportsVision({ architecture: { input_modalities: ['text', 'image', 'file'] } }),
    ).toBe(true);
    expect(readSupportsVision({ architecture: { input_modalities: ['text'] } })).toBe(false);
  });

  it('reads image support from an Anthropic-shaped entry', () => {
    expect(readSupportsVision({ capabilities: { image_input: { supported: true } } })).toBe(true);
    expect(readSupportsVision({ capabilities: { image_input: { supported: false } } })).toBe(false);
  });

  it('returns null when the provider says nothing, rather than guessing from the id', () => {
    expect(readSupportsVision({ id: 'gpt-4o' })).toBeNull();
    expect(readSupportsVision({ architecture: {} })).toBeNull();
    expect(readSupportsVision({ capabilities: { image_input: {} } })).toBeNull();
    expect(readSupportsVision(null)).toBeNull();
  });
});

describe('readModelLabel', () => {
  it("reads OpenRouter's name", () => {
    expect(readModelLabel({ id: 'anthropic/claude-haiku-4.5', name: 'Anthropic: Claude Haiku 4.5' })).toBe(
      'Anthropic: Claude Haiku 4.5',
    );
  });

  it("reads Anthropic's display_name", () => {
    expect(readModelLabel({ id: 'claude-haiku-4-5', display_name: 'Claude Haiku 4.5' })).toBe(
      'Claude Haiku 4.5',
    );
  });

  it('returns null when the provider names nothing usable', () => {
    expect(readModelLabel({ id: 'gpt-4o-mini' })).toBeNull();
    expect(readModelLabel({ id: 'x', name: '   ' })).toBeNull();
    expect(readModelLabel({ id: 'x', name: 42 })).toBeNull();
    expect(readModelLabel(null)).toBeNull();
  });
});

describe('normalizeProviderOfferings', () => {
  it('accepts bare model ids so a host that supplies strings keeps working', () => {
    expect(normalizeProviderOfferings(['a', 'b'])).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('carries a host-declared capability through', () => {
    expect(normalizeProviderOfferings([{ id: 'a', supportsVision: true }, 'b'])).toEqual([
      { id: 'a', supportsVision: true },
      { id: 'b' },
    ]);
  });

  it('carries a host-declared label through', () => {
    expect(normalizeProviderOfferings([{ id: 'a', label: 'Model A' }, 'b'])).toEqual([
      { id: 'a', label: 'Model A' },
      { id: 'b' },
    ]);
  });

  it('drops blanks and keeps the first entry for a repeated id', () => {
    expect(
      normalizeProviderOfferings(['  ', { id: 'a', supportsVision: true }, { id: 'a' }]),
    ).toEqual([{ id: 'a', supportsVision: true }]);
  });
});
