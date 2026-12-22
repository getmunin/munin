import { z } from 'zod';
import { sensitive } from './sensitive.ts';

export const MAX_CUSTOMER_TOOLS = 20;
export const THRELL_CONFIRM_CODE_TOOL = 'identity__confirm_code';

const WorkerId = z.string().min(1).max(128);
const ApiKey = sensitive(z.string().trim().min(1).max(256).optional());

const hasKeySource = (v: { apiKey?: string; setupId?: string }): boolean =>
  v.apiKey !== undefined || v.setupId !== undefined;
const KEY_SOURCE_MESSAGE = 'apiKey or setupId is required';

export const ThrellWorkersBody = z
  .object({ apiKey: ApiKey, setupId: WorkerId.optional() })
  .refine(hasKeySource, { message: KEY_SOURCE_MESSAGE });

export type ThrellWorkersBodyT = z.infer<typeof ThrellWorkersBody>;

export const ThrellToolsBody = z
  .object({ apiKey: ApiKey, setupId: WorkerId.optional(), workerId: WorkerId })
  .refine(hasKeySource, { message: KEY_SOURCE_MESSAGE });

export type ThrellToolsBodyT = z.infer<typeof ThrellToolsBody>;

export const SaveThrellSetupBody = z
  .object({
    apiKey: ApiKey,
    replaces: WorkerId.optional(),
    phone: z.boolean(),
    tools: z.array(z.string().min(1).max(64)).min(1).max(MAX_CUSTOMER_TOOLS).nullable(),
    replaceWebhook: z.boolean().optional(),
  })
  .refine((v) => v.phone || v.tools !== null, {
    message: 'choose phone, chat and email, or both',
  });

export type SaveThrellSetupBodyT = z.infer<typeof SaveThrellSetupBody>;

export interface ThrellWorkerOption {
  id: string;
  name: string;
  phoneNumber: string | null;
}

export interface ThrellWorkersDto {
  accountName: string | null;
  workers: ThrellWorkerOption[];
}

export interface ThrellToolDto {
  name: string;
  title: string;
  description: string | null;
  readOnly: boolean;
  needsVerification: boolean;
}

export interface ThrellVippsDto {
  connected: boolean;
  birthDate: 'not_needed' | 'on' | 'off';
  callbackUrl: string;
  lastLoginAt: string | null;
}

export interface ThrellToolsDto {
  tools: ThrellToolDto[];
  vipps: ThrellVippsDto;
  links: { integrations: string; vipps: string };
}

export interface ThrellSetupDto {
  id: string;
  name: string;
  accountName: string | null;
  phone: { channelId: string; active: boolean } | null;
  chatEmail: { connectionId: string; tools: string[]; lastTestError: string | null } | null;
}

export type ThrellSetupStatusDto =
  | { ok: true; setup: ThrellToolsDto | null }
  | { ok: false; code: string | null; error: string };
