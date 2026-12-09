import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AuthGuard } from '../common/auth/auth.guard.ts';
import { AdmitAdminKeyScope, ControlPlaneGuard } from '../common/auth/control-plane.guard.ts';
import { TenancyInterceptor } from '../common/tenancy/tenancy.interceptor.ts';
import { AuditInterceptor } from '../common/audit/audit.interceptor.ts';
import { TEXT_REPLACEMENTS_MAX, TextReplacementSchema } from '../common/text-replacements.ts';
import {
  KbService,
  KbConflictError,
  KbCurationDecidedError,
  KbInvalidError,
  KbNotFoundError,
  type CurationCandidateDto,
  type CurationCandidateSummary,
  type CurationDecisionDto,
  type DocumentDirectoryRow,
  type DocumentDto,
  type KbDocumentDetailDto,
  type VersionDto,
  type VersionMetaDto,
  type SpaceDto,
  type SpaceWithCountDto,
} from '../modules/kb/kb.service.ts';
import { CONTAINS_QUERY_MAX } from '../common/contains-search.ts';
import { KbSearchService, type DocumentSearchRow } from '../modules/kb/kb.search.ts';
import type { KeysetPage } from '../common/keyset-cursor.ts';

class PublishCandidateBody extends createZodDto(
  z.object({
    targetSpaceSlug: z.string().min(1),
    ifVersion: z.number().int().nonnegative(),
    audiences: z.array(z.string().min(1)).optional(),
  }),
) {}
class PublishRevisionBody extends createZodDto(
  z.object({
    ifCandidateVersion: z.number().int().nonnegative(),
    ifDocumentVersion: z.number().int().nonnegative(),
  }),
) {}
class UpdateCandidateBody extends createZodDto(
  z.object({
    title: z.string().min(1).optional(),
    body: z.string().min(1).optional(),
    textReplacements: z
      .array(TextReplacementSchema)
      .min(1)
      .max(TEXT_REPLACEMENTS_MAX)
      .optional(),
  }),
) {}
class DismissCandidateBody extends createZodDto(
  z.object({
    ifVersion: z.number().int().nonnegative().optional(),
    reason: z.string().min(1).max(500).optional(),
  }),
) {}

const DocumentSearchQuery = z.object({
  q: z.string().max(CONTAINS_QUERY_MAX),
  spaceId: z.string().min(1).max(128).optional(),
});

const DocumentListQuery = z.object({
  spaceId: z.string().min(1).max(128).optional(),
  tag: z.string().min(1).max(200).optional(),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

interface CandidateListResponse {
  items: CurationCandidateSummary[];
}

@Controller('v1/kb/curation/candidates')
@UseGuards(AuthGuard, ControlPlaneGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@AdmitAdminKeyScope('kb:read')
export class KbCandidatesController {
  constructor(private readonly kb: KbService) {}

  @Get()
  async list(): Promise<CandidateListResponse> {
    const items = await this.kb.listCurationCandidates();
    return { items };
  }

  @Get(':id')
  async get(@Param('id') id: string): Promise<CurationCandidateDto> {
    return translate(() => this.kb.getCurationCandidate(id));
  }

  @Patch(':id')
  @HttpCode(200)
  @AdmitAdminKeyScope('kb:write')
  async update(
    @Param('id') id: string,
    @Body() input: UpdateCandidateBody,
  ): Promise<CurationCandidateDto> {
    return translate(async () => {
      const existing = await this.kb.getCurationCandidate(id);
      await this.kb.updateDocument({
        id,
        ifVersion: existing.version,
        title: input.title,
        body: input.body,
        textReplacements: input.textReplacements,
      });
      return this.kb.getCurationCandidate(id);
    });
  }

  @Post(':id/publish')
  @HttpCode(200)
  @AdmitAdminKeyScope('kb:write')
  async publish(
    @Param('id') id: string,
    @Body() input: PublishCandidateBody,
  ): Promise<DocumentDto> {
    return translate(() =>
      this.kb.publishCurationCandidate({
        candidateDocumentId: id,
        targetSpaceSlug: input.targetSpaceSlug,
        ifVersion: input.ifVersion,
        audiences: input.audiences,
      }),
    );
  }

  @Post(':id/publish-revision')
  @HttpCode(200)
  @AdmitAdminKeyScope('kb:write')
  async publishRevision(
    @Param('id') id: string,
    @Body() input: PublishRevisionBody,
  ): Promise<DocumentDto> {
    return translate(() =>
      this.kb.publishCurationRevision({
        candidateDocumentId: id,
        ifCandidateVersion: input.ifCandidateVersion,
        ifDocumentVersion: input.ifDocumentVersion,
      }),
    );
  }

  @Post(':id/dismiss')
  @HttpCode(200)
  @AdmitAdminKeyScope('kb:write')
  async dismiss(
    @Param('id') id: string,
    @Body() input: DismissCandidateBody,
  ): Promise<{ dismissed: true }> {
    const doc = await translate(() => this.kb.getDocument(id));
    await translate(() =>
      this.kb.dismissCurationCandidate({
        id,
        ifVersion: input.ifVersion ?? doc.version,
        reason: input.reason,
      }),
    );
    return { dismissed: true };
  }
}

@Controller('v1/kb/spaces')
@UseGuards(AuthGuard, ControlPlaneGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@AdmitAdminKeyScope('kb:read')
export class KbSpacesController {
  constructor(private readonly kb: KbService) {}

  @Get()
  async list(): Promise<SpaceDto[]> {
    return this.kb.listSpaces();
  }

  @Get('summary')
  async summary(): Promise<{ spaces: SpaceWithCountDto[] }> {
    return { spaces: await this.kb.listSpacesWithCounts() };
  }
}

@Controller('v1/kb/documents')
@UseGuards(AuthGuard, ControlPlaneGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@AdmitAdminKeyScope('kb:read')
export class KbDocumentsController {
  constructor(
    private readonly kb: KbService,
    private readonly search: KbSearchService,
  ) {}

  @Get()
  async list(@Query() query: unknown): Promise<KeysetPage<DocumentDirectoryRow>> {
    const parsed = DocumentListQuery.safeParse(query);
    if (!parsed.success) throw new BadRequestException(parsed.error.message);
    return translate(() => this.kb.listDocumentsPage(parsed.data));
  }

  @Get('search')
  async searchDocuments(@Query() query: unknown): Promise<{ items: DocumentSearchRow[] }> {
    const parsed = DocumentSearchQuery.safeParse(query);
    if (!parsed.success) throw new BadRequestException(parsed.error.message);
    return this.search.searchDirectory({ query: parsed.data.q, spaceId: parsed.data.spaceId });
  }

  @Get(':id/versions')
  async versions(@Param('id') id: string): Promise<{ versions: VersionMetaDto[] }> {
    return { versions: await translateRead(() => this.kb.listVersionsMeta(id)) };
  }

  @Get(':id/versions/:version')
  async version(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
  ): Promise<VersionDto> {
    return translateRead(() => this.kb.getVersion(id, version));
  }

  @Get(':id')
  async get(@Param('id') id: string): Promise<KbDocumentDetailDto> {
    return translateRead(() => this.kb.getDocumentDetail(id));
  }
}

@Controller('v1/kb/curation/decisions')
@UseGuards(AuthGuard, ControlPlaneGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@AdmitAdminKeyScope('kb:read')
export class KbCurationDecisionsController {
  constructor(private readonly kb: KbService) {}

  @Get()
  async list(
    @Query('outcome') outcome?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: CurationDecisionDto[] }> {
    const parsedOutcome =
      outcome === 'published' || outcome === 'dismissed' ? outcome : undefined;
    const parsedLimit = limit ? Number.parseInt(limit, 10) : undefined;
    const items = await translate(() =>
      this.kb.listCurationDecisions({
        outcome: parsedOutcome,
        limit: Number.isFinite(parsedLimit) && parsedLimit! > 0 ? parsedLimit : undefined,
      }),
    );
    return { items };
  }
}

function translateRead<T>(fn: () => Promise<T>): Promise<T> {
  return translate(async () => {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof KbNotFoundError) {
        throw new NotFoundException({ message: err.message, code: err.code });
      }
      throw err;
    }
  });
}

async function translate<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof KbConflictError) {
      throw new ConflictException({ message: err.message, code: err.code });
    }
    if (err instanceof KbCurationDecidedError) {
      throw new ConflictException({ message: err.message, code: err.code });
    }
    if (err instanceof KbInvalidError) {
      throw new BadRequestException({ message: err.message, code: err.code });
    }
    if (err instanceof KbNotFoundError) throw new BadRequestException(err.message);
    throw err;
  }
}
