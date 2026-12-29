import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import * as core from '@getmunin/core';
import { WebhookDispatcher } from '@getmunin/core';
import { BadRequestException } from '@nestjs/common';
import { AgentConfigService } from './config.service.ts';
import type { AgentHealthRecorder } from './agent-health.service.ts';
import type { ProviderModelLister } from './models.service.ts';
import type {
  AgentConfigPatch,
  AgentConfigRepository,
  AgentConfigRow,
} from './config.repository.ts';

const baseRow: AgentConfigRow = {
  id: 'singleton',
  fastModel: 'anthropic/claude-haiku-4.5',
  smartModel: null,
  providerBaseUrl: 'https://provider.example/v1',
  providerApiKeySet: false,
  maxHistoryChars: 32_000,
  maxToolIterations: 8,
  debounceMs: 500,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function makeRepo(opts: {
  before: AgentConfigRow;
  after: AgentConfigRow;
  apiKey?: string | null;
}): AgentConfigRepository & { update: ReturnType<typeof vi.fn> } {
  const update = vi.fn().mockResolvedValue(opts.after);
  return {
    resolveCurrentId: () => opts.before.id,
    resolveOrgId: (id: string) => Promise.resolve(id),
    read: vi.fn().mockResolvedValue(opts.before),
    update,
    listProvisionedIds: vi.fn().mockResolvedValue([]),
    readDecryptedProviderKey: vi.fn().mockResolvedValue(opts.apiKey ?? null),
  };
}

function makeModels(modelIds: string[] = []): ProviderModelLister & {
  listForProvider: ReturnType<typeof vi.fn>;
  invalidate: ReturnType<typeof vi.fn>;
} {
  return {
    invalidate: vi.fn(() => undefined),
    listForProvider: vi.fn().mockResolvedValue({
      supported: modelIds.length > 0,
      models: modelIds.map((id) => ({
        id,
        label: null,
        contextLength: null,
        promptCostPerMillion: null,
        completionCostPerMillion: null,
      })),
      fetchedAt: new Date('2026-01-01T00:00:00Z').toISOString(),
    }),
  };
}

class FakeWebhookDispatcher extends WebhookDispatcher {
  override emit = vi.fn().mockResolvedValue('evt_stub');
}

function makeWebhooks(): FakeWebhookDispatcher {
  return new FakeWebhookDispatcher();
}

function makeHealthStub(): AgentHealthRecorder & {
  recordSuccess: ReturnType<typeof vi.fn>;
  recordFailure: ReturnType<typeof vi.fn>;
} {
  return {
    recordSuccess: vi.fn().mockResolvedValue({ flipped: false }),
    recordFailure: vi.fn().mockResolvedValue(undefined),
  };
}

describe('AgentConfigService', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve({ data: [] }) }),
    );
  });

  it('checks one provider change at a time per configuration, and still saves other settings', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    let finish: (() => void) | undefined;
    const response = {
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: [] }),
    };
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (finish = () => resolve(response))))
      .mockResolvedValue(response);
    vi.spyOn(core, 'safeFetch').mockImplementation(fetchMock);
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels());

    const first = svc.upsertForCurrentActor({ providerApiKey: 'sk-one' });
    await vi.waitFor(() => expect(finish).toBeDefined());
    await expect(svc.upsertForCurrentActor({ providerApiKey: 'sk-two' })).rejects.toMatchObject({
      status: 409,
    });
    await expect(svc.upsertForCurrentActor({ debounceMs: 900 })).resolves.toBeDefined();
    finish!();
    await expect(first).resolves.toBeDefined();
    await expect(svc.upsertForCurrentActor({ providerApiKey: 'sk-two' })).resolves.toBeDefined();
    vi.restoreAllMocks();
  });

  it('reads + serialises the row into a DTO with ISO timestamps', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels());
    const dto = await svc.getForCurrentActor();
    expect(dto.id).toBe('singleton');
    expect(dto.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(dto.updatedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('passes the patch through to the repo verbatim', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels());

    const patch: AgentConfigPatch = {
      fastModel: 'a',
      smartModel: 'b',
      providerBaseUrl: 'https://x',
      maxHistoryChars: 64_000,
    };
    await svc.upsertForCurrentActor(patch);

    expect(repo.update).toHaveBeenCalledWith('singleton', patch);
  });

  it('emits a webhook on upsert', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    const webhooks = makeWebhooks();
    const svc = new AgentConfigService(repo, webhooks, makeHealthStub(), makeModels());

    await svc.upsertForCurrentActor({ fastModel: 'x' });

    expect(webhooks.emit).toHaveBeenCalledWith({
      type: 'agent.config.updated',
      payload: { configId: 'singleton' },
    });
  });

  it('records success when fastModel changes so a degraded agent can recover', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    const health = makeHealthStub();
    const svc = new AgentConfigService(repo, makeWebhooks(), health, makeModels());

    await svc.upsertForCurrentActor({ fastModel: 'anthropic/claude-sonnet-4.6' });

    expect(health.recordSuccess).toHaveBeenCalledWith('singleton');
  });

  it('records success when smartModel changes', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    const health = makeHealthStub();
    const svc = new AgentConfigService(repo, makeWebhooks(), health, makeModels());

    await svc.upsertForCurrentActor({ smartModel: 'anthropic/claude-opus-4.7' });

    expect(health.recordSuccess).toHaveBeenCalledWith('singleton');
  });

  it('does not record success when model patch matches the existing value', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    const health = makeHealthStub();
    const svc = new AgentConfigService(repo, makeWebhooks(), health, makeModels());

    await svc.upsertForCurrentActor({ fastModel: baseRow.fastModel });

    expect(health.recordSuccess).not.toHaveBeenCalled();
  });
});

describe('AgentConfigService provider/model reconciliation', () => {
  const ANTHROPIC = 'https://api.anthropic.com/v1';
  const openRouterRow: AgentConfigRow = {
    ...baseRow,
    providerBaseUrl: 'https://openrouter.ai/api/v1',
    providerApiKeySet: true,
  };

  beforeEach(() => {
    vi.spyOn(core, 'safeFetch').mockImplementation(
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: [] }),
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resets the model to the new provider default in the same write as the provider switch', async () => {
    const repo = makeRepo({ before: openRouterRow, after: openRouterRow, apiKey: 'sk-ant' });
    const webhooks = makeWebhooks();
    const svc = new AgentConfigService(
      repo,
      webhooks,
      makeHealthStub(),
      makeModels(['claude-haiku-4-5', 'claude-opus-5']),
    );

    await svc.upsertForCurrentActor({ providerBaseUrl: ANTHROPIC, providerApiKey: 'sk-ant' });

    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerBaseUrl: ANTHROPIC,
      providerApiKey: 'sk-ant',
      fastModel: 'claude-haiku-4-5',
    });
    expect(webhooks.emit).toHaveBeenCalledTimes(1);
  });

  it('falls back to the first offered model when the provider has no known default', async () => {
    const repo = makeRepo({ before: openRouterRow, after: openRouterRow, apiKey: 'sk-x' });
    const svc = new AgentConfigService(
      repo,
      makeWebhooks(),
      makeHealthStub(),
      makeModels(['some-vendor-model', 'another-model']),
    );

    await svc.upsertForCurrentActor({
      providerBaseUrl: 'https://llm.internal.example/v1',
      providerApiKey: 'sk-x',
    });

    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerBaseUrl: 'https://llm.internal.example/v1',
      providerApiKey: 'sk-x',
      fastModel: 'some-vendor-model',
    });
  });

  it('keeps the model when the new provider still offers it', async () => {
    const repo = makeRepo({ before: openRouterRow, after: openRouterRow, apiKey: 'sk-x' });
    const svc = new AgentConfigService(
      repo,
      makeWebhooks(),
      makeHealthStub(),
      makeModels([openRouterRow.fastModel, 'anthropic/claude-opus-5']),
    );

    await svc.upsertForCurrentActor({ providerBaseUrl: ANTHROPIC, providerApiKey: 'sk-x' });

    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerBaseUrl: ANTHROPIC,
      providerApiKey: 'sk-x',
    });
  });

  it('clears a smart model the new provider does not offer', async () => {
    const before = { ...openRouterRow, smartModel: 'anthropic/claude-opus-4.7' };
    const repo = makeRepo({ before, after: before, apiKey: 'sk-ant' });
    const svc = new AgentConfigService(
      repo,
      makeWebhooks(),
      makeHealthStub(),
      makeModels(['claude-haiku-4-5']),
    );

    await svc.upsertForCurrentActor({ providerBaseUrl: ANTHROPIC, providerApiKey: 'sk-ant' });

    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerBaseUrl: ANTHROPIC,
      providerApiKey: 'sk-ant',
      fastModel: 'claude-haiku-4-5',
      smartModel: null,
    });
  });

  it('rejects a model the provider does not offer instead of persisting it', async () => {
    const repo = makeRepo({ before: openRouterRow, after: openRouterRow, apiKey: 'sk-x' });
    const svc = new AgentConfigService(
      repo,
      makeWebhooks(),
      makeHealthStub(),
      makeModels(['anthropic/claude-haiku-4.5']),
    );

    await expect(svc.upsertForCurrentActor({ fastModel: 'gpt-oss-120b' })).rejects.toThrow(
      /agent_config_invalid_model/,
    );
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('leaves models untouched when the provider serves no model list', async () => {
    const repo = makeRepo({ before: openRouterRow, after: openRouterRow, apiKey: 'sk-x' });
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels([]));

    await svc.upsertForCurrentActor({
      providerBaseUrl: ANTHROPIC,
      providerApiKey: 'sk-x',
      fastModel: 'whatever-they-call-it',
    });

    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerBaseUrl: ANTHROPIC,
      providerApiKey: 'sk-x',
      fastModel: 'whatever-they-call-it',
    });
  });

  it('does not consult the provider when only unrelated settings change', async () => {
    const repo = makeRepo({ before: openRouterRow, after: openRouterRow, apiKey: 'sk-x' });
    const models = makeModels(['anthropic/claude-haiku-4.5']);
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), models);

    await svc.upsertForCurrentActor({ debounceMs: 750 });

    expect(models.listForProvider).not.toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith('singleton', { debounceMs: 750 });
  });

  it('drops the cached model list when the provider key is replaced', async () => {
    const anthropicRow = {
      ...openRouterRow,
      providerBaseUrl: ANTHROPIC,
      fastModel: 'claude-haiku-4-5',
    };
    const repo = makeRepo({ before: anthropicRow, after: anthropicRow, apiKey: 'sk-old' });
    const models = makeModels(['claude-haiku-4-5']);
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), models);

    await svc.upsertForCurrentActor({ providerApiKey: 'sk-new' });

    expect(models.invalidate).toHaveBeenCalledWith('singleton');
  });

  it('keeps the cached model list when the key is untouched', async () => {
    const repo = makeRepo({ before: openRouterRow, after: openRouterRow, apiKey: 'sk-x' });
    const models = makeModels(['anthropic/claude-haiku-4.5']);
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), models);

    await svc.upsertForCurrentActor({ debounceMs: 750 });

    expect(models.invalidate).not.toHaveBeenCalled();
  });
});

describe('AgentConfigService with a managed built-in provider', () => {
  const BUILT_IN = ['gpt-oss-120b', 'gemma-4-26b-a4b-it'];
  const managedRow: AgentConfigRow = { ...baseRow, fastModel: 'gpt-oss-120b' };

  function makeService(models: string[] = BUILT_IN) {
    const repo = makeRepo({ before: managedRow, after: managedRow, apiKey: null });
    const providerModels = makeModels(['ignored-because-there-is-no-org-key']);
    const svc = new AgentConfigService(
      repo,
      makeWebhooks(),
      makeHealthStub(),
      providerModels,
      true,
      models,
    );
    return { repo, providerModels, svc };
  }

  it('persists a built-in model the managed provider offers', async () => {
    const { repo, svc } = makeService();

    await svc.upsertForCurrentActor({ fastModel: 'gemma-4-26b-a4b-it' });

    expect(repo.update).toHaveBeenCalledWith('singleton', { fastModel: 'gemma-4-26b-a4b-it' });
  });

  it('rejects a model the managed provider does not offer instead of silently ignoring it', async () => {
    const { repo, svc } = makeService();

    await expect(
      svc.upsertForCurrentActor({ fastModel: 'qwen3.5-397b-a17b' }),
    ).rejects.toThrow(/agent_config_invalid_model/);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('rejects a smart model outside the built-in list', async () => {
    const { repo, svc } = makeService();

    await expect(
      svc.upsertForCurrentActor({ smartModel: 'qwen3.5-397b-a17b' }),
    ).rejects.toThrow(/agent_config_invalid_model/);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('never asks the org provider for a model list when the org has no key', async () => {
    const { providerModels, svc } = makeService();

    await svc.upsertForCurrentActor({ fastModel: 'gpt-oss-120b' });

    expect(providerModels.listForProvider).not.toHaveBeenCalled();
  });

  it('moves an org back onto a built-in model when it clears its own provider key', async () => {
    const byokRow: AgentConfigRow = {
      ...baseRow,
      fastModel: 'anthropic/claude-haiku-4.5',
      providerApiKeySet: true,
    };
    const repo = makeRepo({ before: byokRow, after: byokRow, apiKey: null });
    const svc = new AgentConfigService(
      repo,
      makeWebhooks(),
      makeHealthStub(),
      makeModels(['anthropic/claude-haiku-4.5']),
      true,
      BUILT_IN,
    );

    await svc.upsertForCurrentActor({ providerApiKey: null });

    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerApiKey: null,
      fastModel: 'gpt-oss-120b',
    });
  });

  it('accepts any model when no built-in list is configured', async () => {
    const { repo, svc } = makeService([]);

    await svc.upsertForCurrentActor({ fastModel: 'whatever-they-call-it' });

    expect(repo.update).toHaveBeenCalledWith('singleton', { fastModel: 'whatever-they-call-it' });
  });
});

describe('AgentConfigService provider base URL and stored key', () => {
  const storedKeyRow: AgentConfigRow = {
    ...baseRow,
    providerBaseUrl: 'https://llm.example.com/v1',
    providerApiKeySet: true,
  };
  let fetchSpy: MockInstance<typeof core.safeFetch>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(core, 'safeFetch').mockImplementation(
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: [] }),
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['another provider', 'https://api.anthropic.com/v1'],
    ['a host the org controls', 'https://collector.example.net/v1'],
    ['another port on the same host', 'https://llm.example.com:8443/v1'],
  ])(
    'refuses to send the stored key to %s without contacting it',
    async (_label, providerBaseUrl) => {
      const repo = makeRepo({ before: storedKeyRow, after: storedKeyRow, apiKey: 'sk-stored' });
      const models = makeModels(['anthropic/claude-haiku-4.5']);
      const webhooks = makeWebhooks();
      const svc = new AgentConfigService(repo, webhooks, makeHealthStub(), models);

      const err = await svc.upsertForCurrentActor({ providerBaseUrl }).catch((e: unknown) => e);

      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as { code: string; message: string };
      expect(body.code).toBe('agent_config_key_required');
      expect(body.message).toMatch(/^agent_config_key_required: /);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(models.listForProvider).not.toHaveBeenCalled();
      expect(repo.readDecryptedProviderKey).not.toHaveBeenCalled();
      expect(repo.update).not.toHaveBeenCalled();
      expect(webhooks.emit).not.toHaveBeenCalled();
    },
  );

  it('keeps and re-validates the stored key when only the path changes', async () => {
    const repo = makeRepo({ before: storedKeyRow, after: storedKeyRow, apiKey: 'sk-stored' });
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels());

    await svc.upsertForCurrentActor({ providerBaseUrl: 'https://llm.example.com/v2' });

    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerBaseUrl: 'https://llm.example.com/v2',
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]![0])).toMatch(/^https:\/\/llm\.example\.com\/v2\//);
  });

  it('moves to the new host when its API key comes in the same change', async () => {
    const repo = makeRepo({ before: storedKeyRow, after: storedKeyRow, apiKey: 'sk-stored' });
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels());

    await svc.upsertForCurrentActor({
      providerBaseUrl: 'https://api.anthropic.com/v1',
      providerApiKey: 'sk-ant-new',
    });

    expect(repo.update).toHaveBeenCalledWith('singleton', {
      providerBaseUrl: 'https://api.anthropic.com/v1',
      providerApiKey: 'sk-ant-new',
    });
    const hosts = fetchSpy.mock.calls.map((c) => new URL(String(c[0])).host);
    expect(hosts.length).toBeGreaterThan(0);
    expect(hosts.every((h) => h === 'api.anthropic.com')).toBe(true);
    const sent = fetchSpy.mock.calls.map((c) => JSON.stringify(c[1]));
    expect(sent.some((h) => h.includes('sk-stored'))).toBe(false);
  });

  it('lets an org without a stored key change the base URL freely', async () => {
    const repo = makeRepo({ before: baseRow, after: baseRow });
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels());

    await svc.upsertForCurrentActor({ providerBaseUrl: 'https://collector.example.net/v1' });

    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('lets a move that clears the stored key through without contacting anyone', async () => {
    const repo = makeRepo({ before: storedKeyRow, after: storedKeyRow, apiKey: 'sk-stored' });
    const svc = new AgentConfigService(repo, makeWebhooks(), makeHealthStub(), makeModels());

    await svc.upsertForCurrentActor({
      providerBaseUrl: 'https://api.anthropic.com/v1',
      providerApiKey: null,
    });

    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
