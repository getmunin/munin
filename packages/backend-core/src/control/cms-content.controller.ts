import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../common/auth/auth.guard.ts';
import { AdmitAdminKeyScope, ControlPlaneGuard } from '../common/auth/control-plane.guard.ts';
import { TenancyInterceptor } from '../common/tenancy/tenancy.interceptor.ts';
import { AuditInterceptor } from '../common/audit/audit.interceptor.ts';
import type { KeysetPage } from '../common/keyset-cursor.ts';
import { CONTAINS_QUERY_MAX, CONTAINS_QUERY_MIN } from '../common/contains-search.ts';
import { CmsSearchService, type EntrySearchRow } from '../modules/cms/cms.search.ts';
import {
  ASSET_KINDS,
  CmsInvalidError,
  CmsService,
  ENTRY_STATUSES,
  type AssetDetailDto,
  type AssetDirectoryRow,
  type CmsDirectoryOverview,
  type CmsEntryDetailDto,
  type CmsEntryDirectoryRow,
  type CmsVersionMetaDto,
  type VersionDto,
} from '../modules/cms/cms.service.ts';

const EntryListQuery = z.object({
  group: z.enum(['translation']).optional(),
  collectionId: z.string().min(1).max(128).optional(),
  status: z.enum(ENTRY_STATUSES).optional(),
  locale: z.string().min(1).max(35).optional(),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const EntrySearchQuery = z.object({
  q: z.string().max(CONTAINS_QUERY_MAX),
  collectionId: z.string().min(1).max(128).optional(),
  status: z.enum(ENTRY_STATUSES).optional(),
  locale: z.string().min(1).max(35).optional(),
});

const AssetListQuery = z.object({
  kind: z.enum(ASSET_KINDS).optional(),
  q: z.string().max(CONTAINS_QUERY_MAX).optional(),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

function invalidQuery(error: z.ZodError): BadRequestException {
  return new BadRequestException({
    message: `cms_invalid: ${error.issues[0]?.message ?? 'invalid query'}`,
    code: 'cms_invalid',
  });
}

@Controller('v1/cms')
@UseGuards(AuthGuard, ControlPlaneGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@AdmitAdminKeyScope('cms:read')
export class CmsContentController {
  constructor(
    private readonly cms: CmsService,
    private readonly search: CmsSearchService,
  ) {}

  @Get('collections')
  async collections(): Promise<CmsDirectoryOverview> {
    return this.cms.listCollectionsWithCounts();
  }

  @Get('entries')
  async entries(@Query() query: Record<string, unknown>): Promise<KeysetPage<CmsEntryDirectoryRow>> {
    const parsed = EntryListQuery.safeParse(query);
    if (!parsed.success) throw invalidQuery(parsed.error);
    const { group, ...scope } = parsed.data;
    if (group === 'translation' && !scope.locale) {
      return translate(() => this.cms.listEntryGroupsPage(scope));
    }
    return translate(() => this.cms.listEntriesPage(scope));
  }

  @Get('entries/search')
  async searchEntries(@Query() query: Record<string, unknown>): Promise<{ items: EntrySearchRow[] }> {
    const parsed = EntrySearchQuery.safeParse(query);
    if (!parsed.success) throw invalidQuery(parsed.error);
    const { q, ...scope } = parsed.data;
    return translate(() => this.search.searchDirectory({ query: q, ...scope }));
  }

  @Get('entries/:id')
  async entry(@Param('id') id: string): Promise<CmsEntryDetailDto> {
    return translate(() => this.cms.getEntryDetail(id));
  }

  @Get('entries/:id/versions')
  async versions(@Param('id') id: string): Promise<{ versions: CmsVersionMetaDto[] }> {
    return { versions: await translate(() => this.cms.listVersionsMeta(id)) };
  }

  @Get('entries/:id/versions/:version')
  async version(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
  ): Promise<VersionDto> {
    return translate(() => this.cms.getVersion(id, version));
  }

  @Get('assets')
  async assets(@Query() query: Record<string, unknown>): Promise<KeysetPage<AssetDirectoryRow>> {
    const parsed = AssetListQuery.safeParse(query);
    if (!parsed.success) throw invalidQuery(parsed.error);
    const { q, ...rest } = parsed.data;
    const contains = q?.trim();
    return translate(() =>
      this.cms.listAssetsPage({
        ...rest,
        contains: contains && contains.length >= CONTAINS_QUERY_MIN ? contains : undefined,
      }),
    );
  }

  @Get('assets/:id')
  async asset(@Param('id') id: string): Promise<AssetDetailDto> {
    return translate(() => this.cms.getAssetDetail(id));
  }
}

async function translate<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof CmsInvalidError) {
      throw new BadRequestException({ message: err.message, code: err.code });
    }
    if (err instanceof NotFoundException) {
      throw new NotFoundException({ message: err.message, code: 'cms_not_found' });
    }
    throw err;
  }
}
