import { describe, it, expect, vi } from 'vitest';
import { runSkillPass, withAllowedTools, withPinnedArgs, type SkillReader } from './skill-pass.ts';
import { createStubProvider } from './providers/stub.ts';
import type {
  ChatMessage,
  McpTool,
  McpToolHandle,
  McpToolResult,
  ProviderResponse,
} from './types.ts';

const noopMcp: McpToolHandle = {
  listTools: () => Promise.resolve([]),
  callTool: () => Promise.resolve({ content: [] }),
};

const noopSkills: SkillReader = {
  readSkill: () => Promise.resolve(null),
};

describe('runSkillPass', () => {
  it('returns skipped:no_provider_key when providerApiKey is empty', async () => {
    const result = await runSkillPass({
      mcp: noopMcp,
      skills: noopSkills,
      providerBaseUrl: 'http://localhost:1',
      providerApiKey: '',
      model: 'm',
      skillUri: 'skill://x/y',
      userPrompt: 'go',
    });
    expect(result).toEqual({ ok: false, skipped: 'no_provider_key' });
  });

  it('returns skipped:skill_missing when readSkill resolves to null', async () => {
    const result = await runSkillPass({
      mcp: noopMcp,
      skills: noopSkills,
      providerBaseUrl: 'http://localhost:1',
      providerApiKey: 'k',
      model: 'm',
      skillUri: 'skill://x/missing',
      userPrompt: 'go',
      logger: { info: () => {}, warn: () => {}, error: () => {} },
    });
    expect(result).toEqual({ ok: false, skipped: 'skill_missing' });
  });

  it('withAllowedTools lists and calls only exactly-named tools', async () => {
    const allTools: McpTool[] = [
      { name: 'kb_search', description: 'a', inputSchema: { type: 'object', properties: {} } },
      { name: 'kb_propose_curation_candidate', description: 'b', inputSchema: { type: 'object', properties: {} } },
      { name: 'conv_get_conversation', description: 'c', inputSchema: { type: 'object', properties: {} } },
      { name: 'cms_list_collections', description: 'd', inputSchema: { type: 'object', properties: {} } },
      { name: 'ping', description: 'f', inputSchema: { type: 'object', properties: {} } },
    ];
    const callSpy = vi.fn((): Promise<McpToolResult> => Promise.resolve({ content: [] }));
    const inner: McpToolHandle = {
      listTools: () => Promise.resolve(allTools),
      callTool: callSpy,
    };
    const handle = withAllowedTools(inner, ['conv_get_conversation', 'kb_search']);

    const tools = await handle.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['conv_get_conversation', 'kb_search']);

    const blocked = await handle.callTool('cms_list_collections', {});
    expect(blocked.isError).toBe(true);
    expect(callSpy).not.toHaveBeenCalled();

    await handle.callTool('kb_search', { q: 'x' });
    expect(callSpy).toHaveBeenCalledWith('kb_search', { q: 'x' });
  });

  it('withAllowedTools refuses a longer tool name that merely starts with an allowed one', async () => {
    const allTools: McpTool[] = [
      { name: 'conv_set_topic', description: 'a', inputSchema: { type: 'object', properties: {} } },
      { name: 'conv_set_topic_automation', description: 'b', inputSchema: { type: 'object', properties: {} } },
    ];
    const callSpy = vi.fn((): Promise<McpToolResult> => Promise.resolve({ content: [] }));
    const handle = withAllowedTools(
      { listTools: () => Promise.resolve(allTools), callTool: callSpy },
      ['conv_set_topic'],
    );

    expect((await handle.listTools()).map((t) => t.name)).toEqual(['conv_set_topic']);
    const blocked = await handle.callTool('conv_set_topic_automation', { mode: 'auto' });
    expect(blocked.isError).toBe(true);
    expect(callSpy).not.toHaveBeenCalled();
  });

  it('withAllowedTools with an empty list exposes and calls nothing', async () => {
    const callSpy = vi.fn((): Promise<McpToolResult> => Promise.resolve({ content: [] }));
    const handle = withAllowedTools(
      {
        listTools: () =>
          Promise.resolve([
            { name: 'cms_list_collections', description: 'a', inputSchema: { type: 'object', properties: {} } },
          ]),
        callTool: callSpy,
      },
      [],
    );
    expect(await handle.listTools()).toEqual([]);
    expect((await handle.callTool('cms_list_collections', {})).isError).toBe(true);
    expect(callSpy).not.toHaveBeenCalled();
  });

  it('withPinnedArgs refuses a call whose pinned argument names another record', async () => {
    const callSpy = vi.fn((): Promise<McpToolResult> => Promise.resolve({ content: [] }));
    const handle = withPinnedArgs(
      { listTools: () => Promise.resolve([]), callTool: callSpy },
      { conv_get_conversation: { id: 'ccv_own' } },
    );

    const elsewhere = await handle.callTool('conv_get_conversation', { id: 'ccv_other' });
    expect(elsewhere.isError).toBe(true);
    const omitted = await handle.callTool('conv_get_conversation', {});
    expect(omitted.isError).toBe(true);
    expect(callSpy).not.toHaveBeenCalled();

    await handle.callTool('conv_get_conversation', { id: 'ccv_own' });
    await handle.callTool('kb_search', { q: 'x' });
    expect(callSpy).toHaveBeenNthCalledWith(1, 'conv_get_conversation', { id: 'ccv_own' });
    expect(callSpy).toHaveBeenNthCalledWith(2, 'kb_search', { q: 'x' });
  });

  it('withPinnedArgs does not treat inherited object keys as pinned tools', async () => {
    const callSpy = vi.fn((): Promise<McpToolResult> => Promise.resolve({ content: [] }));
    const handle = withPinnedArgs(
      { listTools: () => Promise.resolve([]), callTool: callSpy },
      { conv_get_conversation: { id: 'ccv_own' } },
    );
    await handle.callTool('toString', { id: 'x' });
    expect(callSpy).toHaveBeenCalledWith('toString', { id: 'x' });
  });

  it('keeps a skill pass on its pinned record even when the model asks for another one', async () => {
    const callSpy = vi.fn((): Promise<McpToolResult> => Promise.resolve({ content: [] }));
    let turn = 0;
    const provider = (): Promise<ProviderResponse> => {
      turn += 1;
      if (turn === 1) {
        return Promise.resolve({
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'c1',
                type: 'function',
                function: { name: 'conv_get_conversation', arguments: JSON.stringify({ id: 'ccv_other' }) },
              },
            ],
          },
          finishReason: 'tool_calls',
        });
      }
      return Promise.resolve({ message: { role: 'assistant', content: 'done' }, finishReason: 'stop' });
    };
    const result = await runSkillPass({
      mcp: {
        listTools: () =>
          Promise.resolve([
            { name: 'conv_get_conversation', description: 'c', inputSchema: { type: 'object', properties: {} } },
          ]),
        callTool: callSpy,
      },
      skills: { readSkill: () => Promise.resolve('# skill body') },
      providerBaseUrl: 'https://api.anthropic.com',
      providerApiKey: 'k',
      model: 'm',
      skillUri: 'skill://crm/extract-contact-from-message',
      userPrompt: 'go',
      providerImpl: provider,
      allowedTools: ['conv_get_conversation'],
      pinnedArgs: { conv_get_conversation: { id: 'ccv_own' } },
      logger: { info: () => {}, warn: () => {}, error: () => {} },
    });
    expect(result.ok).toBe(true);
    expect(callSpy).not.toHaveBeenCalled();
  });

  it('reports the tokens a pass spent before the provider failed mid-loop', async () => {
    let turn = 0;
    const provider = (): Promise<ProviderResponse> => {
      turn += 1;
      if (turn === 1) {
        return Promise.resolve({
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [{ id: 'c1', type: 'function', function: { name: 'kb_search', arguments: '{}' } }],
          },
          finishReason: 'tool_calls',
          usage: { prompt_tokens: 1_000, completion_tokens: 200, total_tokens: 1_200 },
        });
      }
      return Promise.reject(new Error('socket hang up'));
    };
    const result = await runSkillPass({
      mcp: {
        listTools: () =>
          Promise.resolve([{ name: 'kb_search', description: 's', inputSchema: { type: 'object', properties: {} } }]),
        callTool: () => Promise.resolve({ content: [] }),
      },
      skills: { readSkill: () => Promise.resolve('# skill body') },
      providerBaseUrl: 'https://api.anthropic.com',
      providerApiKey: 'k',
      model: 'm',
      skillUri: 'skill://kb/review-content',
      userPrompt: 'go',
      providerImpl: provider,
      allowedTools: ['kb_search'],
      logger: { info: () => {}, warn: () => {}, error: () => {} },
    });
    expect(result).toMatchObject({ ok: false, skipped: 'agent_error', totalTokens: 1_200 });
  });

  it.each([
    ['no allow-list', undefined],
    ['an empty allow-list', []],
  ])('refuses to run a skill with %s instead of granting every tool', async (_label, allowedTools) => {
    const provider = vi.fn(
      (): Promise<ProviderResponse> =>
        Promise.resolve({ message: { role: 'assistant', content: 'done' }, finishReason: 'stop' }),
    );
    const listTools = vi.fn(() => Promise.resolve([]));
    const result = await runSkillPass({
      mcp: { listTools, callTool: () => Promise.resolve({ content: [] }) },
      skills: { readSkill: () => Promise.resolve('# skill body') },
      providerBaseUrl: 'https://api.anthropic.com',
      providerApiKey: 'k',
      model: 'm',
      skillUri: 'skill://x/unmapped',
      userPrompt: 'go',
      providerImpl: provider,
      allowedTools,
      logger: { info: () => {}, warn: () => {}, error: () => {} },
    });
    expect(result).toEqual({ ok: false, skipped: 'no_tool_allowlist' });
    expect(provider).not.toHaveBeenCalled();
    expect(listTools).not.toHaveBeenCalled();
  });

  it('puts conversation images on the synthetic user turn so the curator can see them', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: { get: () => '3' },
        arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const seen: ChatMessage[][] = [];
    const provider = (args: { messages: ChatMessage[] }): Promise<ProviderResponse> => {
      seen.push(args.messages);
      return Promise.resolve({
        message: { role: 'assistant', content: 'done' },
        finishReason: 'stop',
      });
    };
    try {
      const result = await runSkillPass({
        mcp: noopMcp,
        skills: { readSkill: () => Promise.resolve('# skill body') },
        providerBaseUrl: 'https://api.anthropic.com',
        providerApiKey: 'k',
        model: 'm',
        skillUri: 'skill://conv/set-topic-and-title',
        userPrompt: 'title this conversation',
        userPromptAttachments: [
          { mime: 'image/png', url: 'https://assets.example.com/a.png', name: 'a.png' },
        ],
        providerImpl: provider,
        allowedTools: ['conv_get_conversation'],
      });
      expect(result.ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith('https://assets.example.com/a.png');
      const userTurn = seen[0]?.find((m) => m.role === 'user');
      expect(userTurn?.images).toHaveLength(1);
      expect(userTurn?.images?.[0]?.mime).toBe('image/png');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves the user turn imageless when the job names no conversation attachments', async () => {
    const seen: ChatMessage[][] = [];
    const provider = (args: { messages: ChatMessage[] }): Promise<ProviderResponse> => {
      seen.push(args.messages);
      return Promise.resolve({
        message: { role: 'assistant', content: 'done' },
        finishReason: 'stop',
      });
    };
    const result = await runSkillPass({
      mcp: noopMcp,
      skills: { readSkill: () => Promise.resolve('# skill body') },
      providerBaseUrl: 'https://api.anthropic.com',
      providerApiKey: 'k',
      model: 'm',
      skillUri: 'skill://conv/set-topic-and-title',
      userPrompt: 'title this conversation',
      providerImpl: provider,
      allowedTools: ['conv_get_conversation'],
    });
    expect(result.ok).toBe(true);
    expect(seen[0]?.find((m) => m.role === 'user')?.images).toBeUndefined();
  });
});

describe('a skill pass with prefetched reads and finishing writes', () => {
  const tool = (name: string): McpTool => ({
    name,
    description: name,
    inputSchema: { type: 'object', properties: {} },
  });
  const text = (value: unknown): McpToolResult => ({
    content: [{ type: 'text', text: JSON.stringify(value) }],
  });
  const usage = { prompt_tokens: 900, completion_tokens: 100, total_tokens: 1_000 };
  const calls = (...named: Array<[string, Record<string, unknown>]>): ProviderResponse => ({
    message: {
      role: 'assistant',
      content: null,
      tool_calls: named.map(([name, args], index) => ({
        id: `c${index}`,
        type: 'function',
        function: { name, arguments: JSON.stringify(args) },
      })),
    },
    finishReason: 'tool_calls',
    usage,
  });
  const done: ProviderResponse = {
    message: { role: 'assistant', content: 'done' },
    finishReason: 'stop',
    usage,
  };

  function run(
    responses: ProviderResponse[],
    results: (name: string, args: Record<string, unknown>) => McpToolResult = (name) =>
      name === 'conv_get_conversation'
        ? text({ id: 'ccv_1', subject: null, messages: [{ id: 'm1', authorType: 'end_user', body: 'I was charged twice', seenAt: null }] })
        : text({ ok: true }),
    overrides: Partial<Parameters<typeof runSkillPass>[0]> = {},
  ) {
    const stub = createStubProvider({ responses });
    const callTool = vi.fn((name: string, args: Record<string, unknown>) =>
      Promise.resolve(results(name, args)),
    );
    const names = [
      'conv_get_conversation',
      'conv_list_topics',
      'conv_create_topic',
      'conv_set_topic',
      'conv_set_subject',
    ];
    const result = runSkillPass({
      mcp: { listTools: () => Promise.resolve(names.map(tool)), callTool },
      skills: { readSkill: () => Promise.resolve('# skill body') },
      providerBaseUrl: 'https://llm.example.com',
      providerApiKey: 'k',
      model: 'm',
      skillUri: 'skill://conv/set-topic-and-title',
      userPrompt: 'title this conversation',
      providerImpl: stub.provider,
      allowedTools: names,
      prefetch: [
        { name: 'conv_get_conversation', args: { id: 'ccv_1' } },
        { name: 'conv_list_topics', args: {} },
      ],
      finishAfterTools: ['conv_set_topic', 'conv_set_subject'],
      logger: { info: () => {}, warn: () => {}, error: () => {} },
      ...overrides,
    });
    return { result, stub, callTool };
  }

  it('finishes in one model call when both writes come in the same turn', async () => {
    const { result, stub } = run([
      calls(['conv_set_topic', { topicId: 't' }], ['conv_set_subject', { subject: 's' }]),
    ]);
    expect(await result).toMatchObject({ ok: true, finishReason: 'stop', totalTokens: 1_000 });
    expect(stub.calls).toHaveLength(1);
    const turn = stub.calls[0]?.messages.find((m) => m.role === 'user')?.content ?? '';
    expect(turn).toContain('title this conversation');
    expect(turn).toContain('<tool_result tool="conv_get_conversation"><data>');
    expect(turn).toContain('I was charged twice');
    expect(turn).not.toContain('seenAt');
  });

  it('waits for the second write when the model makes one write per turn', async () => {
    const { result, stub, callTool } = run([
      calls(['conv_set_topic', { topicId: 't' }]),
      calls(['conv_set_subject', { subject: 's' }]),
    ]);
    expect((await result).ok).toBe(true);
    expect(stub.calls).toHaveLength(2);
    expect(callTool).toHaveBeenCalledWith('conv_set_subject', { subject: 's' });
  });

  it('lets the model file under a topic it had to create first', async () => {
    const { result, stub, callTool } = run([
      calls(['conv_create_topic', { name: 'Billing' }], ['conv_set_subject', { subject: 's' }]),
      calls(['conv_set_topic', { topicId: 'new' }]),
    ]);
    expect((await result).ok).toBe(true);
    expect(stub.calls).toHaveLength(2);
    expect(callTool).toHaveBeenLastCalledWith('conv_set_topic', { topicId: 'new' });
  });

  it('gives the model another turn when a finishing write is refused', async () => {
    let refused = false;
    const { result, stub } = run(
      [
        calls(['conv_set_topic', { topicId: 'bad' }], ['conv_set_subject', { subject: 's' }]),
        calls(['conv_set_topic', { topicId: 'good' }]),
      ],
      (name, args) => {
        if (name === 'conv_set_topic' && args.topicId === 'bad') {
          refused = true;
          return { ...text({ error: 'no such topic' }), isError: true };
        }
        return text({ messages: [] });
      },
    );
    expect((await result).ok).toBe(true);
    expect(refused).toBe(true);
    expect(stub.calls).toHaveLength(2);
  });

  it('leaves a failed prefetch out so the model can read it itself', async () => {
    const { result, stub } = run([done], (name) =>
      name === 'conv_get_conversation' ? { ...text('boom'), isError: true } : text([]),
    );
    expect((await result).ok).toBe(true);
    const turn = stub.calls[0]?.messages.find((m) => m.role === 'user')?.content ?? '';
    expect(turn).not.toContain('boom');
    expect(turn).toContain('<tool_result tool="conv_list_topics">');
  });

  it('keeps the prefetched conversation when it retries without images', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => '3' },
          arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
        }),
      ),
    );
    const turns: ChatMessage[] = [];
    try {
      const { result } = run([], undefined, {
        model: 'text-only-model',
        userPromptAttachments: [
          { mime: 'image/png', url: 'https://assets.example.com/a.png', name: 'a.png' },
        ],
        providerImpl: ({ messages }) => {
          const user = messages.find((m) => m.role === 'user');
          if (user) turns.push({ ...user });
          return turns.length === 1
            ? Promise.reject(Object.assign(new Error('no vision'), { status: 400 }))
            : Promise.resolve(done);
        },
      });
      expect((await result).ok).toBe(true);
      expect(turns[0]?.images).toHaveLength(1);
      expect(turns[1]?.images).toBeUndefined();
      expect(turns[1]?.content?.match(/I was charged twice/g)).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('withPinnedArgs accepts any id on a pinned list and refuses the rest', async () => {
    const callTool = vi.fn(() => Promise.resolve(text({})));
    const handle = withPinnedArgs(
      { listTools: () => Promise.resolve([]), callTool },
      { conv_get_conversation: { id: ['ccv_1', 'ccv_2'] } },
    );
    expect((await handle.callTool('conv_get_conversation', { id: 'ccv_2' })).isError).toBeFalsy();
    expect((await handle.callTool('conv_get_conversation', { id: 'ccv_3' })).isError).toBe(true);
    expect((await handle.callTool('conv_get_conversation', {})).isError).toBe(true);
    expect(callTool).toHaveBeenCalledTimes(1);
  });
});
