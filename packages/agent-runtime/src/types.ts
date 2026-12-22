import type { VerificationComponent } from '@getmunin/types';
import type { QuotedHistoryTurn } from './quoted-history.ts';

export type AuthorType = 'user' | 'agent' | 'end_user' | 'system' | 'staff';

export interface ConversationAttachment {
  mime: string;
  url: string | null;
  name?: string;
}

export interface ConversationMessage {
  authorType: AuthorType;
  body: string;
  createdAt?: string;
  attachments?: ConversationAttachment[];
  quotedHistory?: QuotedHistoryTurn[];
}

export interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
}

export interface AgentConfig {
  provider: ProviderConfig;
  model: string;
  systemPrompt: string;
  volatileSystemPrompt?: string;
  maxToolIterations?: number;
  maxTokens?: number;
  temperature?: number;
  maxHistoryChars?: number;
  responseFormat?: 'json_object';
  enablePromptCache?: boolean;
  supportsVision?: boolean | null;
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

export interface McpToolResult {
  content: Array<{ type: 'text'; text: string } | { type: string; [key: string]: unknown }>;
  isError?: boolean;
  verification?: ToolVerification;
}

export interface ToolVerification {
  connectionId: string;
  component: VerificationComponent | null;
}

export interface McpToolHandle {
  listTools(): Promise<McpTool[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<McpToolResult>;
}

export interface ToolCallTrace {
  name: string;
  args: Record<string, unknown>;
  result: McpToolResult;
}

export interface AgentReply {
  body: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model: string;
  finishReason: 'stop' | 'length' | 'tool_iteration_limit' | 'error';
  toolCalls: ToolCallTrace[];
  recoveredTextToolCalls?: number;
}

export interface ChatImage {
  mime: string;
  base64: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  images?: ChatImage[];
  name?: string;
  tool_call_id?: string;
  tool_calls?: ChatToolCall[];
  providerContentBlocks?: unknown[];
  volatile?: boolean;
}

export interface ChatToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatToolDefinition {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
}

export interface ProviderUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

export interface ProviderResponse {
  message: ChatMessage;
  usage?: ProviderUsage;
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
}

export interface ProviderCallArgs {
  config: AgentConfig;
  messages: ChatMessage[];
  tools: ChatToolDefinition[];
  abortSignal?: AbortSignal;
}

export type Provider = (args: ProviderCallArgs) => Promise<ProviderResponse>;
