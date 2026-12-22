import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { encryptSecretSql, getCurrentContext } from '@getmunin/core';
import { schema } from '@getmunin/db';
import type {
  SaveThrellSetupBodyT,
  ThrellSetupDto,
  ThrellSetupStatusDto,
  ThrellToolsBodyT,
  ThrellToolsDto,
  ThrellWorkersBodyT,
  ThrellWorkersDto,
} from '@getmunin/types';
import { ConnectorsService } from '../../connectors/connectors.service.ts';
import {
  CUSTOM_MCP_VENDOR,
  readThrellLink,
  withThrellConfirmTool,
  type ThrellLink,
} from '../../connectors/custom-mcp.adapter.ts';
import { ChannelAdminService } from '../channels/channel-admin.service.ts';
import { tryParseStoredConfig } from '../channels/stored-config.ts';
import { ConvService } from '../conv.service.ts';
import { ThrellClientService, type ThrellMuninConnection } from './threll-client.service.ts';
import { StoredThrellConfigSchema, ThrellService, type StoredThrellConfig } from './threll.service.ts';

interface PhoneChannel {
  id: string;
  name: string;
  active: boolean;
  config: StoredThrellConfig;
}

interface LookupConnection {
  id: string;
  name: string;
  tools: string[];
  lastTestError: string | null;
  link: ThrellLink;
}

interface StoredSetup {
  workerId: string;
  channels: PhoneChannel[];
  connection: LookupConnection | null;
}

interface ThrellTarget {
  apiKey: string;
  accountId: string;
  accountName: string | null;
  workerId: string;
  workerName: string;
}

const CODED_ERRORS = new Set([
  'threll_unauthorized',
  'threll_worker_not_found',
  'threll_account_not_found',
  'threll_setup_unreadable',
]);

@Injectable()
export class ThrellSetupService {
  private readonly logger = new Logger(ThrellSetupService.name);

  constructor(
    @Inject(ThrellClientService) private readonly client: ThrellClientService,
    @Inject(ThrellService) private readonly channels: ThrellService,
    @Inject(ConnectorsService) private readonly connectors: ConnectorsService,
    @Inject(ChannelAdminService) private readonly channelAdmin: ChannelAdminService,
    @Inject(ConvService) private readonly conv: ConvService,
  ) {}

  async list(): Promise<ThrellSetupDto[]> {
    return [...(await this.load()).values()].map(toDto);
  }

  async listWorkers(input: ThrellWorkersBodyT): Promise<ThrellWorkersDto> {
    const apiKey = input.apiKey ?? (await this.storedKey(await this.require(input.setupId!)));
    const account = unwrap(await this.client.fetchCurrentAccount({ apiKey })).account;
    const { workers } = unwrap(await this.client.listWorkers({ apiKey, accountId: account.id }));
    return {
      accountName: account.name,
      workers: workers.map((worker) => ({
        id: worker.id,
        name: worker.name ?? worker.id,
        phoneNumber: worker.inboundPhoneNumber ?? worker.outboundPhoneNumber ?? null,
      })),
    };
  }

  async listTools(input: ThrellToolsBodyT): Promise<ThrellToolsDto> {
    const apiKey = input.apiKey ?? (await this.storedKey(await this.require(input.setupId!)));
    const { account } = unwrap(await this.client.fetchCurrentAccount({ apiKey }));
    return unwrap(
      await this.client.describeMuninSetup({
        apiKey,
        accountId: account.id,
        workerId: input.workerId,
      }),
    ).setup;
  }

  async status(setupId: string): Promise<ThrellSetupStatusDto> {
    const setup = await this.require(setupId);
    const target = {
      apiKey: await this.storedKey(setup),
      accountId: accountIdOf(setup),
      workerId: setup.workerId,
    };
    const result = setup.connection
      ? await this.client.describeMuninSetup(target)
      : await this.client.fetchWorker(target);
    if (!result.ok) {
      return {
        ok: false,
        code: CODED_ERRORS.has(result.error) ? result.error : null,
        error: result.error,
      };
    }
    return { ok: true, setup: 'setup' in result ? result.setup : null };
  }

  async save(workerId: string, input: SaveThrellSetupBodyT): Promise<ThrellSetupDto> {
    const setups = await this.load();
    const current = setups.get(input.replaces ?? workerId) ?? null;
    if (input.replaces !== undefined && input.replaces !== workerId) {
      if (!current) throw notFound(input.replaces);
      if (setups.has(workerId)) {
        throw new ConflictException({
          message: 'threll_setup_exists: this threll is already set up in Munin',
          code: 'threll_setup_exists',
        });
      }
    }
    const target = await this.resolveTarget(workerId, input.apiKey, current);
    const previous = current?.connection ?? null;
    const created = await this.saveLookups(target, previous, input.tools);
    try {
      await this.savePhone(target, current?.channels ?? [], input);
    } catch (err) {
      if (created) await this.revoke(target, created.id);
      throw err;
    }
    if (previous && (created || input.tools === null)) {
      const { accountId, remoteConnectionId, encryptedApiKey } = previous.link;
      const apiKey =
        accountId === target.accountId
          ? target.apiKey
          : await this.client.loadSecret(encryptedApiKey);
      await this.revoke({ apiKey, accountId }, remoteConnectionId);
    }
    return toDto(await this.require(workerId));
  }

  async remove(setupId: string): Promise<{ removed: true; id: string; revoked: boolean }> {
    const setup = await this.require(setupId);
    await this.archiveChannels(setup.channels);
    if (!setup.connection) return { removed: true, id: setupId, revoked: true };
    const { link, id } = setup.connection;
    await this.connectors.deleteConnection({ connectionId: id });
    const revoked = await this.revoke(
      { apiKey: await this.client.loadSecret(link.encryptedApiKey), accountId: link.accountId },
      link.remoteConnectionId,
    );
    return { removed: true, id: setupId, revoked };
  }

  private async resolveTarget(
    workerId: string,
    newKey: string | undefined,
    current: StoredSetup | null,
  ): Promise<ThrellTarget> {
    if (!newKey && !current) {
      throw new BadRequestException('threll_invalid: apiKey is required the first time');
    }
    const apiKey = newKey ?? (await this.storedKey(current!));
    const { account } = unwrap(await this.client.fetchCurrentAccount({ apiKey }));
    const { worker } = unwrap(
      await this.client.fetchWorker({ apiKey, accountId: account.id, workerId }),
    );
    return {
      apiKey,
      accountId: account.id,
      accountName: account.name,
      workerId,
      workerName: worker.name ?? workerId,
    };
  }

  private async saveLookups(
    target: ThrellTarget,
    previous: LookupConnection | null,
    tools: string[] | null,
  ): Promise<ThrellMuninConnection | null> {
    if (tools === null) {
      if (previous) await this.connectors.deleteConnection({ connectionId: previous.id });
      return null;
    }
    const allowedTools = withThrellConfirmTool(tools);
    if (previous && previous.link.workerId === target.workerId && !previous.lastTestError) {
      await this.connectors.setAllowedTools({
        connectionId: previous.id,
        toolNames: allowedTools,
      });
      await this.writeLink(previous.id, target, previous.link.remoteConnectionId);
      return null;
    }
    const { connection: remote } = unwrap(
      await this.client.createMuninConnection({
        ...target,
        muninOrgId: getCurrentContext().actor!.orgId,
      }),
    );
    try {
      const config = { url: remote.url, bearerToken: remote.token, allowedTools };
      const name = await this.freeName(`Threll · ${target.workerName}`, previous?.id);
      const saved = previous
        ? await this.connectors.updateConnection({ connectionId: previous.id, name, config })
        : await this.connectors.createConnection({ vendor: CUSTOM_MCP_VENDOR, name, config });
      await this.writeLink(saved.id, target, remote.id);
    } catch (err) {
      await this.revoke(target, remote.id);
      throw err;
    }
    return remote;
  }

  private async savePhone(
    target: ThrellTarget,
    existing: PhoneChannel[],
    input: SaveThrellSetupBodyT,
  ): Promise<void> {
    if (!input.phone) {
      await this.archiveChannels(existing);
      return;
    }
    const config = {
      apiKey: target.apiKey,
      accountId: target.accountId,
      workerId: target.workerId,
    };
    if (existing.length === 0) {
      await this.channels.createChannel({
        name: target.workerName,
        config,
        replaceWebhook: input.replaceWebhook,
      });
      return;
    }
    for (const channel of existing) {
      const moved = channel.config.workerId !== target.workerId;
      if (!moved && input.apiKey === undefined) continue;
      await this.channels.updateChannel({
        channelId: channel.id,
        ...(moved && { name: target.workerName }),
        config,
        replaceWebhook: input.replaceWebhook,
      });
    }
  }

  private async archiveChannels(channels: PhoneChannel[]): Promise<void> {
    for (const { id } of channels) {
      await this.channelAdmin.onArchive(id);
      await this.conv.archiveChannel(id);
    }
  }

  private async writeLink(
    connectionId: string,
    target: ThrellTarget,
    remoteConnectionId: string,
  ): Promise<void> {
    const { db } = getCurrentContext();
    const [encrypted] = await db.execute<{ ct: string } & Record<string, unknown>>(
      sql`SELECT ${encryptSecretSql(target.apiKey)} AS ct`,
    );
    if (!encrypted?.ct) throw new ConflictException('encryption_failed');
    const link: ThrellLink = {
      accountId: target.accountId,
      accountName: target.accountName,
      workerId: target.workerId,
      workerName: target.workerName,
      remoteConnectionId,
      encryptedApiKey: encrypted.ct,
    };
    await db
      .update(schema.connectorConnections)
      .set({
        config: sql`${schema.connectorConnections.config} || ${JSON.stringify({ threll: link })}::jsonb`,
        lastTestError: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.connectorConnections.id, connectionId));
  }

  private async freeName(base: string, ownId: string | undefined): Promise<string> {
    const taken = new Set(
      (await this.connectors.listConnections())
        .filter((connection) => connection.id !== ownId)
        .map((connection) => connection.name),
    );
    let name = base;
    for (let i = 2; taken.has(name); i += 1) name = `${base} ${i}`;
    return name;
  }

  private async revoke(
    creds: { apiKey: string; accountId: string },
    connectionId: string,
  ): Promise<boolean> {
    const result = await this.client.revokeMuninConnection({
      apiKey: creds.apiKey,
      accountId: creds.accountId,
      connectionId,
    });
    if (!result.ok) {
      this.logger.warn(`could not revoke Threll connection ${connectionId}: ${result.error}`);
    }
    return result.ok;
  }

  private async storedKey(setup: StoredSetup): Promise<string> {
    return this.client.loadSecret(
      setup.connection?.link.encryptedApiKey ?? setup.channels[0]!.config.encryptedApiKey,
    );
  }

  private async require(workerId: string): Promise<StoredSetup> {
    const setup = (await this.load()).get(workerId);
    if (!setup) throw notFound(workerId);
    return setup;
  }

  private async load(): Promise<Map<string, StoredSetup>> {
    const ctx = getCurrentContext();
    const orgId = ctx.actor!.orgId;
    const channelRows = await ctx.db
      .select()
      .from(schema.convChannels)
      .where(
        and(
          eq(schema.convChannels.orgId, orgId),
          eq(schema.convChannels.type, 'voice'),
          eq(schema.convChannels.vendor, 'threll'),
          isNull(schema.convChannels.archivedAt),
        ),
      )
      .orderBy(asc(schema.convChannels.createdAt));
    const connectionRows = await ctx.db
      .select()
      .from(schema.connectorConnections)
      .where(
        and(
          eq(schema.connectorConnections.orgId, orgId),
          eq(schema.connectorConnections.vendor, CUSTOM_MCP_VENDOR),
        ),
      )
      .orderBy(asc(schema.connectorConnections.createdAt));

    const setups = new Map<string, StoredSetup>();
    const setupFor = (workerId: string): StoredSetup => {
      const setup = setups.get(workerId) ?? { workerId, channels: [], connection: null };
      setups.set(workerId, setup);
      return setup;
    };
    for (const { id, name, active, config } of channelRows) {
      const stored = tryParseStoredConfig(StoredThrellConfigSchema, config);
      if (stored) setupFor(stored.workerId).channels.push({ id, name, active, config: stored });
    }
    for (const { id, name, config, lastTestError } of connectionRows) {
      const link = readThrellLink(config);
      if (!link) continue;
      const tools = Array.isArray(config.allowedTools) ? (config.allowedTools as string[]) : [];
      setupFor(link.workerId).connection = { id, name, tools, lastTestError, link };
    }
    return setups;
  }
}

function accountIdOf(setup: StoredSetup): string {
  return setup.connection?.link.accountId ?? setup.channels[0]!.config.accountId;
}

function toDto({ workerId, channels, connection }: StoredSetup): ThrellSetupDto {
  const channel = channels.find(({ active }) => active) ?? channels[0];
  return {
    id: workerId,
    name: connection?.link.workerName ?? channel?.name ?? workerId,
    accountName: connection?.link.accountName ?? null,
    phone: channel ? { channelId: channel.id, active: channel.active } : null,
    chatEmail: connection
      ? {
          connectionId: connection.id,
          tools: connection.tools,
          lastTestError: connection.lastTestError,
        }
      : null,
  };
}

function notFound(workerId: string): NotFoundException {
  return new NotFoundException({
    message: `threll_setup_not_found: ${workerId} is not set up in Munin`,
    code: 'threll_setup_not_found',
  });
}

function unwrap<T extends { ok: true }>(result: T | { ok: false; error: string }): T {
  if (result.ok) return result;
  throw new BadRequestException(
    CODED_ERRORS.has(result.error) ? { message: result.error, code: result.error } : result.error,
  );
}
