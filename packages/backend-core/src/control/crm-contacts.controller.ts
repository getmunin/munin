import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard } from '../common/auth/auth.guard.ts';
import { AdmitAdminKeyScope, ControlPlaneGuard } from '../common/auth/control-plane.guard.ts';
import { TenancyInterceptor } from '../common/tenancy/tenancy.interceptor.ts';
import { AuditInterceptor } from '../common/audit/audit.interceptor.ts';
import { CONTAINS_QUERY_MAX } from '../common/contains-search.ts';
import { CrmInvalidError } from '../modules/crm/crm.errors.ts';
import { CONTACT_REACH, WAITING_ON } from '../modules/crm/contact-match.ts';
import {
  CONTACT_SORTS,
  ContactDirectoryService,
  type ContactDirectoryPage,
} from '../modules/crm/contact-directory.service.ts';
import {
  ContactProfileService,
  type ContactProfileDto,
} from '../modules/crm/contact-profile.service.ts';
import {
  ContactTimelineService,
  TIMELINE_ACTORS,
  type ContactTimelinePage,
} from '../modules/crm/contact-timeline.service.ts';

const DirectoryQuery = z.object({
  q: z.string().max(CONTAINS_QUERY_MAX).optional(),
  segmentId: z.string().min(1).max(128).optional(),
  companyId: z.string().min(1).max(128).optional(),
  status: z.enum(CONTACT_REACH).optional(),
  waiting: z.enum(WAITING_ON).optional(),
  sort: z.enum(CONTACT_SORTS).optional(),
  cursor: z.string().min(1).max(1024).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const TimelineQuery = z.object({
  before: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  actor: z.enum(TIMELINE_ACTORS).optional(),
});

function invalidQuery(error: z.ZodError): BadRequestException {
  return new BadRequestException({
    message: `crm_invalid: ${error.issues[0]?.message ?? 'invalid query'}`,
    code: 'crm_invalid',
  });
}

@Controller('v1/crm/contacts')
@UseGuards(AuthGuard, ControlPlaneGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@AdmitAdminKeyScope('crm:read')
export class CrmContactsController {
  constructor(
    private readonly directory: ContactDirectoryService,
    private readonly profiles: ContactProfileService,
    private readonly timelines: ContactTimelineService,
  ) {}

  @Get()
  async list(@Query() query: Record<string, unknown>): Promise<ContactDirectoryPage> {
    const parsed = DirectoryQuery.safeParse(query);
    if (!parsed.success) throw invalidQuery(parsed.error);
    const { q, status, waiting, ...rest } = parsed.data;
    return translate(() =>
      this.directory.listContactDirectory({ ...rest, query: q, reach: status, waitingOn: waiting }),
    );
  }

  @Get(':id')
  async profile(@Param('id') id: string): Promise<ContactProfileDto> {
    return translate(() => this.profiles.getContactProfile(id));
  }

  @Get(':id/timeline')
  async timeline(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
  ): Promise<ContactTimelinePage> {
    const parsed = TimelineQuery.safeParse(query);
    if (!parsed.success) throw invalidQuery(parsed.error);
    return translate(() => this.timelines.getContactTimeline({ contactId: id, ...parsed.data }));
  }
}

async function translate<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof CrmInvalidError) {
      throw new BadRequestException({ message: err.message, code: err.code });
    }
    if (err instanceof NotFoundException) {
      throw new NotFoundException({ message: err.message, code: 'crm_contact_not_found' });
    }
    throw err;
  }
}
