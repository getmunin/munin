import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { McpTool } from '@getmunin/mcp-toolkit';
import {
  ACTIVITY_TYPES,
  CONSENT_LAWFUL_BASES,
  CrmService,
  MERGE_CONFIDENCES,
  MERGE_STATUSES,
  RELATIONSHIP_TYPES,
} from './crm.service.ts';
import { AddressDeliverabilityService } from './address-deliverability.service.ts';
import { ContactTimelineService, TIMELINE_ACTORS } from './contact-timeline.service.ts';
import { ADDRESS_DELIVERABILITY_STATES } from './address-deliverability.ts';
import { IdMapSchema } from '../../common/transfer/transfer.types.ts';
import { INSPECTOR_APP_URI } from '../../mcp/inspector.resource.ts';

const TagsSchema = z.array(z.string().min(1).max(64)).max(32);
const ActivityType = z.enum(ACTIVITY_TYPES);

const ListContactsInput = z.object({
  companyId: z.string().optional(),
  tag: z.string().optional(),
  limit: z.number().int().positive().max(200).optional(),
});

const GetContactInput = z.object({ id: z.string() });

const ListAddressDeliverabilityInput = z.object({
  state: z.enum(ADDRESS_DELIVERABILITY_STATES).optional(),
  limit: z.number().int().positive().max(200).optional(),
});

const SetAddressDeliverabilityInput = z.object({
  address: z.string().email(),
  state: z.enum(['valid', 'undeliverable']),
  note: z.string().max(500).optional(),
});

const FindContactInput = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().optional(),
  })
  .refine((v) => v.email || v.phone, {
    message: 'at least one of email or phone is required',
  });

const ContactPatchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional(),
  title: z.string().max(120).optional(),
  address: z.string().max(500).optional(),
  companyId: z.string().nullable().optional(),
  ownerUserId: z.string().nullable().optional(),
  tags: TagsSchema.optional(),
  customFields: z.record(z.string(), z.unknown()).optional(),
  doNotContact: z.boolean().optional(),
});

const CreateContactInput = z.object({
  name: z.string().min(1).max(200).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional(),
  title: z.string().max(120).optional(),
  address: z.string().max(500).optional(),
  companyId: z.string().optional(),
  endUserId: z.string().optional(),
  tags: TagsSchema.optional(),
  customFields: z.record(z.string(), z.unknown()).optional(),
});

const UpdateContactInput = z.object({
  id: z.string(),
  patch: ContactPatchSchema,
  mode: z
    .enum(['fill-null', 'overwrite'])
    .optional()
    .describe(
      "When 'fill-null', only applies patch keys whose existing value on the contact is null or empty — non-null fields are left untouched. Default 'overwrite' applies the patch as-is. Curator skills that backfill automated data should pass 'fill-null'; human-driven dashboard edits should use the default.",
    ),
});

const ApplyConversationIdentityInput = z.object({
  conversationId: z.string().min(1),
  name: z.string().min(1).max(200).optional(),
  email: z.string().email().max(320).optional(),
  phone: z
    .string()
    .max(40)
    .regex(/^\+?[0-9 ().-]+$/, 'phone may only contain digits, spaces, and + ( ) . -')
    .optional(),
  title: z.string().min(1).max(120).optional(),
});

const BulkCreateInput = z.object({
  contacts: z.array(CreateContactInput).max(500),
});

const SearchContactsInput = z.object({
  query: z.string().min(1).max(200),
  limit: z.number().int().positive().max(100).optional(),
});

const OwnerUserIdSchema = z
  .string()
  .min(1)
  .describe('User id of an org member, or "me" for the signed-in person making the call.');

const RegistrationSchema = z.object({
  country: z
    .string()
    .length(2)
    .describe('Two-letter ISO 3166 code of the country whose business registry issued the number, e.g. NO, SE, DK, FI, GB.'),
  number: z
    .string()
    .min(1)
    .max(64)
    .describe('The registry number as written (orgnr, organisationsnummer, CVR, Y-tunnus, Companies House number). Spaces, dots and dashes are ignored.'),
});

const ListCompaniesInput = z.object({
  tag: z.string().optional(),
  ownerUserId: OwnerUserIdSchema.optional(),
  unowned: z.boolean().optional().describe('Only companies with no owner.'),
  limit: z.number().int().positive().max(200).optional(),
});

const GetCompanyInput = z.object({ id: z.string() });

const SearchCompaniesInput = z.object({
  query: z.string().min(1).max(200),
  limit: z.number().int().positive().max(100).optional(),
});

const LookupCompaniesInput = z.object({
  registrations: z.array(RegistrationSchema).max(200).optional(),
  domains: z.array(z.string().min(1).max(200)).max(200).optional(),
});

const CreateCompanyInput = z.object({
  name: z.string().min(1).max(200),
  domain: z.string().max(200).optional(),
  registration: RegistrationSchema.optional(),
  ownerUserId: OwnerUserIdSchema.optional(),
  tags: TagsSchema.optional(),
  customFields: z.record(z.string(), z.unknown()).optional(),
});

const UpdateCompanyInput = z.object({
  id: z.string(),
  patch: z.object({
    name: z.string().min(1).max(200).optional(),
    domain: z.string().max(200).nullable().optional(),
    registration: RegistrationSchema.nullable().optional(),
    ownerUserId: OwnerUserIdSchema.nullable().optional(),
    tags: TagsSchema.optional(),
    customFields: z.record(z.string(), z.unknown()).optional(),
  }),
  mode: z
    .enum(['fill-null', 'overwrite'])
    .optional()
    .describe(
      "When 'fill-null', only applies patch keys whose current value on the company is empty. Default 'overwrite' applies the patch as-is.",
    ),
});

const CreatePipelineInput = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(64),
  stages: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        winLoss: z.enum(['open', 'won', 'lost']).optional(),
      }),
    )
    .min(1)
    .max(20),
});

const ListDealsInput = z.object({
  pipelineId: z.string().optional(),
  stageId: z.string().optional(),
  limit: z.number().int().positive().max(200).optional(),
});

const CreateDealInput = z.object({
  name: z.string().min(1).max(200),
  pipelineId: z.string(),
  stageId: z.string().optional(),
  amountCents: z.number().int().nonnegative().optional(),
  currency: z.string().min(3).max(8).optional(),
  primaryContactId: z.string().optional(),
  companyId: z.string().optional(),
  expectedCloseAt: z.string().datetime().optional(),
});

const ChangeStageInput = z.object({
  dealId: z.string(),
  stageId: z.string(),
});

const LogActivityInput = z.object({
  type: ActivityType,
  subject: z.string().max(300).optional(),
  body: z.string().max(50_000).optional(),
  contactId: z.string().optional(),
  companyId: z.string().optional(),
  dealId: z.string().optional(),
  dueAt: z.string().datetime().optional(),
  completedAt: z.string().datetime().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const ContactTimelineInput = z.object({
  contactId: z.string().min(1).max(64).describe('The CRM contact id (cct_…).'),
  before: z.string().min(1).max(512).optional().describe('nextCursor from the previous page.'),
  limit: z.number().int().min(1).max(100).optional().describe('Items per page, default 50.'),
  actor: z
    .enum(TIMELINE_ACTORS)
    .optional()
    .describe('Only events by the contact, by the team, or by the system (journeys, deals, record changes).'),
});

const ListActivitiesInput = z.object({
  contactId: z.string().optional(),
  dealId: z.string().optional(),
  companyId: z.string().optional(),
  limit: z.number().int().positive().max(200).optional(),
});

const SetAiSummaryInput = z.object({
  entityType: z.enum(['contact', 'company', 'deal']),
  id: z.string(),
  summary: z.string().nullable().optional(),
  nextAction: z.string().nullable().optional(),
});

const EmptyInput = z.object({});

const MergeConfidenceSchema = z.enum(MERGE_CONFIDENCES);
const MergeStatusSchema = z.enum(MERGE_STATUSES);

const ProposeMergeInput = z.object({
  contactAId: z.string().min(1).max(64),
  contactBId: z.string().min(1).max(64),
  confidence: MergeConfidenceSchema,
  evidence: z.record(z.string(), z.unknown()),
  recommendedKeeperId: z.string().min(1).max(64),
  recommendedPatch: z.record(z.string(), z.unknown()).optional(),
});

const ListMergeProposalsInput = z.object({
  status: MergeStatusSchema.optional(),
  limit: z.number().int().positive().max(200).optional(),
});

const ApplyMergeProposalInput = z.object({
  id: z.string().min(1).max(64),
  fingerprint: z
    .string()
    .min(1)
    .max(64)
    .describe(
      'The `mergeFingerprint` carried by the proposal as it was read, binding this apply to that exact keeper and patch.',
    ),
});

const DismissMergeProposalInput = z.object({
  id: z.string().min(1).max(64),
  reason: z.string().max(500).optional(),
});

const SegmentFilterSchema = z.object({
  tagsAny: z.array(z.string().min(1).max(64)).max(32).optional(),
  tagsAll: z.array(z.string().min(1).max(64)).max(32).optional(),
  companyId: z.string().min(1).max(64).optional(),
  searchQuery: z.string().min(1).max(200).optional(),
  contactedSince: z.string().datetime().optional(),
  events: z
    .array(
      z.object({
        name: z.string().regex(/^[a-z0-9_.-]{1,64}$/),
        occurred: z.boolean(),
        withinDays: z.number().int().min(1).max(3650).optional(),
        minCount: z.number().int().min(1).max(10_000).optional(),
      }),
    )
    .max(5)
    .optional(),
});

const CreateSegmentInput = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional(),
  filter: SegmentFilterSchema,
});

const UpdateSegmentInput = z.object({
  id: z.string().min(1).max(64),
  patch: z
    .object({
      name: z.string().min(1).max(120).optional(),
      description: z.string().max(1000).nullable().optional(),
      filter: SegmentFilterSchema.optional(),
    })
    .refine((p) => Object.keys(p).length > 0, { message: 'patch must contain at least one field' }),
});

const GetSegmentInput = z.object({ id: z.string().min(1).max(64) });

const DeleteSegmentInput = z.object({ id: z.string().min(1).max(64) });

const ListContactsInSegmentInput = z.object({
  id: z.string().min(1).max(64),
  limit: z.number().int().positive().max(500).optional(),
});

const SetContactConsentInput = z.object({
  contactId: z.string().min(1).max(64),
  lawfulBasis: z.enum(CONSENT_LAWFUL_BASES),
  source: z.string().min(1).max(120),
  evidence: z.record(z.string(), z.unknown()).optional(),
  givenAt: z.string().datetime().optional(),
});

const CustomFieldsSchema = z.record(z.string(), z.unknown());
const RelationshipEntityTypeSchema = z.enum(RELATIONSHIP_TYPES);

const CrmImportInput = z.object({
  records: z.object({
    pipelines: z.array(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120),
        slug: z.string().min(1).max(64),
        stages: z.array(
          z.object({
            id: z.string(),
            name: z.string().min(1).max(120),
            position: z.number().int().nonnegative(),
            winLoss: z.enum(['open', 'won', 'lost']),
          }),
        ),
      }),
    ),
    segments: z.array(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120),
        description: z.string().nullable().optional(),
        filterDefinition: SegmentFilterSchema,
      }),
    ),
    companies: z.array(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        domain: z.string().max(200).nullable().optional(),
        registrationCountry: z.string().max(2).nullable().optional(),
        registrationNumber: z.string().max(64).nullable().optional(),
        tags: TagsSchema,
        customFields: CustomFieldsSchema,
      }),
    ),
    contacts: z.array(
      z.object({
        id: z.string(),
        companyId: z.string().nullable().optional(),
        name: z.string().max(200).nullable().optional(),
        email: z.string().nullable().optional(),
        phone: z.string().max(40).nullable().optional(),
        title: z.string().max(120).nullable().optional(),
        address: z.string().max(500).nullable().optional(),
        tags: TagsSchema,
        customFields: CustomFieldsSchema,
      }),
    ),
    deals: z.array(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        pipelineId: z.string(),
        stageId: z.string(),
        amountCents: z.number().int().nullable().optional(),
        currency: z.string().max(8).nullable().optional(),
        primaryContactId: z.string().nullable().optional(),
        companyId: z.string().nullable().optional(),
        expectedCloseAt: z.string().nullable().optional(),
      }),
    ),
    activities: z.array(
      z.object({
        id: z.string(),
        type: ActivityType,
        subject: z.string().nullable().optional(),
        body: z.string().nullable().optional(),
        contactId: z.string().nullable().optional(),
        companyId: z.string().nullable().optional(),
        dealId: z.string().nullable().optional(),
        dueAt: z.string().nullable().optional(),
        completedAt: z.string().nullable().optional(),
        metadata: CustomFieldsSchema,
      }),
    ),
    relationships: z.array(
      z.object({
        id: z.string(),
        fromType: RelationshipEntityTypeSchema,
        fromId: z.string(),
        toType: RelationshipEntityTypeSchema,
        toId: z.string(),
        role: z.string().min(1).max(64),
        startedAt: z.string().nullable().optional(),
        endedAt: z.string().nullable().optional(),
        metadata: CustomFieldsSchema,
      }),
    ),
  }),
  idMap: IdMapSchema.optional(),
});

@Injectable()
export class CrmAdminTools {
  constructor(
    @Inject(CrmService) private readonly crm: CrmService,
    @Inject(AddressDeliverabilityService)
    private readonly deliverability: AddressDeliverabilityService,
    @Inject(ContactTimelineService) private readonly timelines: ContactTimelineService,
  ) {}

  @McpTool({
    name: 'crm_list_contacts',
    title: 'CRM: List contacts',
    description: 'List contacts in your org, newest-updated first. Filter by company or tag.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ListContactsInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listContacts(args: z.infer<typeof ListContactsInput>) {
    return this.crm.listContacts(args);
  }

  @McpTool({
    name: 'crm_get_contact',
    title: 'CRM: Read contact',
    description:
      "Read one contact, including AI fields, tags, custom fields, and compliance flags. `deliverability` reports whether mail can physically reach the contact's email address, which is separate from consent — it is null while the address is fine.",
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: GetContactInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  getContact(args: z.infer<typeof GetContactInput>) {
    return this.crm.getContact(args.id);
  }

  @McpTool({
    name: 'crm_lookup_contact',
    title: 'CRM: Look up contact by email or phone',
    description:
      'Find an existing contact by email and/or phone before creating a new one. Returns null if no match.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: FindContactInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  findContact(args: z.infer<typeof FindContactInput>) {
    return this.crm.findContact(args);
  }

  @McpTool({
    name: 'crm_create_contact',
    title: 'CRM: Create contact',
    description: 'Create a new contact. Search with crm_lookup_contact first to avoid duplicates.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: CreateContactInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  createContact(args: z.infer<typeof CreateContactInput>) {
    return this.crm.createContact(args);
  }

  @McpTool({
    name: 'crm_update_contact',
    title: 'CRM: Update contact',
    description:
      "Update fields on a contact. Only keys present in `patch` are touched; omitted keys are preserved. `customFields` is a partial patch — keys you send replace the corresponding keys; keys you omit are preserved (send `key: null` to clear a single custom field). Setting `doNotContact: true` also stamps `unsubscribedAt`; setting it false clears it. Pass `mode: 'fill-null'` from automated/curator contexts to refuse overwriting existing non-null values (only null/empty fields are filled). Default `mode: 'overwrite'` applies the patch as-is and is appropriate for human-driven edits.",
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: UpdateContactInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  updateContact(args: z.infer<typeof UpdateContactInput>) {
    return this.crm.updateContact(args);
  }

  @McpTool({
    name: 'crm_apply_conversation_identity',
    title: 'CRM: Apply conversation identity',
    description:
      "Record identity details an end-user volunteered in one conversation (name, email, phone, title) onto that conversation's own CRM contact. The contact is resolved server-side: the one already linked to the conversation's end-user, else an unlinked contact matching an email or phone the conversation has proven (a channel- or org-attested identity whose messages neither failed DMARC nor arrived forwarded), else a new contact linked to the end-user and tagged `from-chat`. Only empty fields are filled; existing values, tags, owner, custom fields and do-not-contact status are never changed. An email or phone the conversation has not proven is dropped when another contact already holds it. Mailing-list, auto-reply and bounce senders are skipped, and a role-account sender records its email only. Returns the action taken, the contact id, and the fields written.",
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: ApplyConversationIdentityInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  applyConversationIdentity(args: z.infer<typeof ApplyConversationIdentityInput>) {
    return this.crm.applyConversationIdentity(args);
  }

  @McpTool({
    name: 'crm_bulk_create_contacts',
    title: 'CRM: Bulk-create contacts',
    description:
      'Bulk-create contacts with dedupe + compliance checks: rows whose email or phone already match a do_not_contact contact are skipped, as are rows that would duplicate an existing contact.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: BulkCreateInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  bulkCreateContacts(args: z.infer<typeof BulkCreateInput>) {
    return this.crm.bulkCreateContacts(args.contacts);
  }

  @McpTool({
    name: 'crm_search_contacts',
    title: 'CRM: Search contacts',
    description:
      'Substring search across name, email, phone, and title. Returns contacts ordered newest-updated first.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: SearchContactsInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  searchContacts(args: z.infer<typeof SearchContactsInput>) {
    return this.crm.searchContacts(args);
  }

  @McpTool({
    name: 'crm_list_companies',
    title: 'CRM: List companies',
    description:
      'List companies in your org, newest-updated first. Filter by tag, by owner (`ownerUserId`, or `"me"` for the signed-in person), or to companies nobody owns yet (`unowned: true`).',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ListCompaniesInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listCompanies(args: z.infer<typeof ListCompaniesInput>) {
    return this.crm.listCompanies(args);
  }

  @McpTool({
    name: 'crm_get_company',
    title: 'CRM: Read company',
    description:
      'Read one company: name, domain, business registration, owner, tags, custom fields and AI fields, plus how many contacts belong to it (`contactCount`) and how many of its deals are still in an open stage (`openDealCount`).',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: GetCompanyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  getCompany(args: z.infer<typeof GetCompanyInput>) {
    return this.crm.getCompanyDetail(args.id);
  }

  @McpTool({
    name: 'crm_search_companies',
    title: 'CRM: Search companies',
    description:
      'Search companies by part of their name or domain (case-insensitive), or by an exact registration number with spaces, dots and dashes ignored. Newest-updated first.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: SearchCompaniesInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  searchCompanies(args: z.infer<typeof SearchCompaniesInput>) {
    return this.crm.searchCompanies(args);
  }

  @McpTool({
    name: 'crm_lookup_companies',
    title: 'CRM: Look up companies by registration or domain',
    description:
      'Check which of up to 200 business registrations and 200 website domains already belong to a company in the CRM — for example a list of prospects from a business registry, before creating any of them. Inputs are normalized the way companies are stored, so `NO 123 456 785 MVA` matches `123456785` and `https://www.acme.example/about` matches `acme.example`. Returns only the inputs that matched, each with its company, plus `invalid` for registrations that are not a valid number for their country. An input with no match is simply absent.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: LookupCompaniesInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  lookupCompanies(args: z.infer<typeof LookupCompaniesInput>) {
    return this.crm.lookupCompanies(args);
  }

  @McpTool({
    name: 'crm_create_company',
    title: 'CRM: Create company',
    description:
      'Create a new company. `registration` is its national business registration: the registry\'s country code and number. The number is normalized, and for NO, SE, DK and FI its check digit is verified. An org holds each registration once, so a duplicate fails with `crm_company_registration_conflict` naming the company that has it. `ownerUserId` must be an org member, or `"me"`.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: CreateCompanyInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  createCompany(args: z.infer<typeof CreateCompanyInput>) {
    return this.crm.createCompany(args);
  }

  @McpTool({
    name: 'crm_update_company',
    title: 'CRM: Update company',
    description:
      "Update fields on a company. Only keys present in `patch` are touched. `customFields` is a partial patch — keys you send replace the corresponding keys, keys you omit are kept, and `key: null` clears one. `registration: null` removes the registration; a registration another company already holds fails with `crm_company_registration_conflict`. `ownerUserId` must be an org member or `\"me\"`, and `null` clears the owner. Pass `mode: 'fill-null'` from automated contexts so existing values are never overwritten.",
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: UpdateCompanyInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  updateCompany(args: z.infer<typeof UpdateCompanyInput>) {
    return this.crm.updateCompany(args);
  }

  @McpTool({
    name: 'crm_list_pipelines',
    title: 'CRM: List sales pipelines',
    description: 'List sales pipelines for your org with their stages in position order.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: EmptyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listPipelines() {
    return this.crm.listPipelines();
  }

  @McpTool({
    name: 'crm_create_pipeline',
    title: 'CRM: Create sales pipeline',
    description:
      'Create a new sales pipeline with at least one stage. Stages are inserted in array order; mark a stage `winLoss: "won"` or `"lost"` to record terminal outcomes.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: CreatePipelineInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  createPipeline(args: z.infer<typeof CreatePipelineInput>) {
    return this.crm.createPipeline(args);
  }

  @McpTool({
    name: 'crm_list_deals',
    title: 'CRM: List deals',
    description: 'List deals, optionally filtered by pipeline or stage.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ListDealsInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listDeals(args: z.infer<typeof ListDealsInput>) {
    return this.crm.listDeals(args);
  }

  @McpTool({
    name: 'crm_create_deal',
    title: 'CRM: Create deal',
    description:
      'Create a new deal in a pipeline. If `stageId` is omitted, the deal lands in the pipeline\'s first stage by position.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: CreateDealInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  createDeal(args: z.infer<typeof CreateDealInput>) {
    return this.crm.createDeal(args);
  }

  @McpTool({
    name: 'crm_change_deal_stage',
    title: 'CRM: Change deal stage',
    description:
      'Move a deal to a new stage. If the destination stage is a won/lost terminal, `closedAt` is stamped automatically.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: ChangeStageInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  changeStage(args: z.infer<typeof ChangeStageInput>) {
    return this.crm.changeStage(args);
  }

  @McpTool({
    name: 'crm_log_activity',
    title: 'CRM: Log activity',
    description:
      'Record an activity (note / call / email / meeting / task) against a contact, company, or deal. If `contactId` is set, the contact\'s `lastContactedAt` is also bumped.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: LogActivityInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  logActivity(args: z.infer<typeof LogActivityInput>) {
    return this.crm.logActivity(args);
  }

  @McpTool({
    name: 'crm_list_activities',
    title: 'CRM: List activities',
    description: 'List CRM activities filtered by contact, deal, or company.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ListActivitiesInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listActivities(args: z.infer<typeof ListActivitiesInput>) {
    return this.crm.listActivities(args);
  }

  @McpTool({
    name: 'crm_get_contact_timeline',
    title: 'CRM: Get contact timeline',
    description:
      "One contact's history across modules, newest first: conversations, logged activities, outreach and broadcast emails sent, journey entries, goals and exits, deals opened and closed, product events and website visits (both rolled up per day), consent and unsubscribe. Each item says whether the contact, the team or the system acted, and actor narrows the page to one of them. Pages with the returned nextCursor.",
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ContactTimelineInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  contactTimeline(args: z.infer<typeof ContactTimelineInput>) {
    return this.timelines.getContactTimeline(args);
  }

  @McpTool({
    name: 'crm_set_ai_summary',
    title: 'CRM: Set AI summary or next action',
    description:
      'Set the AI-generated summary and/or next-action for a contact, company, or deal. These live in dedicated columns so agents do not pollute the human-edited description.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: SetAiSummaryInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  setAiSummary(args: z.infer<typeof SetAiSummaryInput>) {
    return this.crm.setAiSummary(args);
  }

  @McpTool({
    name: 'crm_propose_merge',
    title: 'CRM: Propose a merge candidate',
    description:
      'File a structured proposal that two contacts are the same person. Pass `confidence` ("high" | "medium"), `evidence` (the matched signals — same email, same phone, similar name, etc.), `recommendedKeeperId` (which row to keep), and optionally `recommendedPatch` (fields to copy onto the keeper from the duplicate). Idempotent on the (contactA, contactB) pair while a pending proposal exists — calling again upserts the existing pending row. Rejects with a conflict when the pair has already been merged: either side carrying `customFields.mergedInto`, or an `applied` proposal already on record for the pair. The CRM clean-contact-data curator runs this on a periodic cadence; see `skill://crm/clean-contact-data`.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: ProposeMergeInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  proposeMergeCandidate(args: z.infer<typeof ProposeMergeInput>) {
    return this.crm.proposeMerge(args);
  }

  @McpTool({
    name: 'crm_list_merge_proposals',
    title: 'CRM: List merge proposals',
    description:
      'List CRM merge proposals, defaulting to `status: "pending"` (the operator review queue). Returns each proposal with both contacts embedded as summaries — no extra `crm_get_contact` calls needed. Pass `status: "dismissed"` once per curator pass to skip pairs the operator has already rejected. In hosts that support MCP Apps this renders an interactive review panel with side-by-side contact comparison and per-proposal apply/dismiss actions.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ListMergeProposalsInput,
    readOnlyHint: true,
    destructiveHint: false,
    _meta: { ui: { resourceUri: INSPECTOR_APP_URI }, 'ui/resourceUri': INSPECTOR_APP_URI },
  })
  listMergeProposals(args: z.infer<typeof ListMergeProposalsInput>) {
    return this.crm.listMergeProposals(args);
  }

  @McpTool({
    name: 'crm_apply_merge_proposal',
    title: 'CRM: Apply a merge proposal',
    description:
      "Atomically apply a pending merge proposal: copies `recommendedPatch` fields onto the keeper, reassigns the duplicate's activities, deals and relationships onto the keeper, archives the duplicate (adds `dedup-archived-YYYY-MM` tag, sets `customFields.mergedInto = <keeperId>`, sets `doNotContact: true`), dismisses any other pending proposals that reference the duplicate, and marks the proposal `applied`. The apply is bound to the proposal it was given: `fingerprint` must match the current `mergeFingerprint`, so a proposal whose keeper, patch or confidence changed since it was read is refused with a conflict and stays pending. Throws if the proposal is not in `pending` status.",
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: ApplyMergeProposalInput,
    readOnlyHint: false,
    destructiveHint: true,
    _meta: { ui: { visibility: ['app'] } },
  })
  applyMergeProposal(args: z.infer<typeof ApplyMergeProposalInput>) {
    return this.crm.applyMergeProposal(args);
  }

  @McpTool({
    name: 'crm_dismiss_merge_proposal',
    title: 'CRM: Dismiss a merge proposal',
    description:
      'Mark a pending merge proposal as dismissed (the operator decided these are not the same person). The next CRM hygiene curator pass queries dismissed proposals and skips refiling the same pair. Optional `reason` is stored for audit. Throws if the proposal is not in `pending` status.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: DismissMergeProposalInput,
    readOnlyHint: false,
    destructiveHint: true,
    _meta: { ui: { visibility: ['app'] } },
  })
  dismissMergeProposal(args: z.infer<typeof DismissMergeProposalInput>) {
    return this.crm.dismissMergeProposal(args);
  }

  @McpTool({
    name: 'crm_list_segments',
    title: 'CRM: List segments',
    description:
      'List saved contact segments. A segment is a named CRM filter — used as the audience for outreach campaigns and other targeting workflows. Returns each segment with its filter definition.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: EmptyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listSegments() {
    return this.crm.listSegments();
  }

  @McpTool({
    name: 'crm_get_segment',
    title: 'CRM: Read segment',
    description: 'Read one segment, including its filter definition.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: GetSegmentInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  getSegment(args: z.infer<typeof GetSegmentInput>) {
    return this.crm.getSegment(args.id);
  }

  @McpTool({
    name: 'crm_create_segment',
    title: 'CRM: Create segment',
    description:
      'Create a saved contact segment. `filter` supports tagsAny (any-of match), tagsAll (all-of match), companyId, searchQuery (substring over name/email/title), contactedSince (ISO-8601 — narrows to contacts NOT contacted since that timestamp), and events (up to 5 behaviour filters on product events sent to POST /v1/events: `{ name, occurred, withinDays?, minCount? }` keeps contacts who did — or, with occurred:false, did not — trigger that event, optionally within the last N days and at least minCount times; list names with analytics_list_product_event_names). Combine fields and they AND together.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: CreateSegmentInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  createSegment(args: z.infer<typeof CreateSegmentInput>) {
    return this.crm.createSegment(args);
  }

  @McpTool({
    name: 'crm_update_segment',
    title: 'CRM: Update segment',
    description: 'Patch a segment: rename, edit description, or replace the filter.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: UpdateSegmentInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  updateSegment(args: z.infer<typeof UpdateSegmentInput>) {
    return this.crm.updateSegment(args);
  }

  @McpTool({
    name: 'crm_delete_segment',
    title: 'CRM: Delete segment',
    description: 'Delete a segment. Outreach campaigns referencing it will fail until reassigned.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: DeleteSegmentInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  deleteSegment(args: z.infer<typeof DeleteSegmentInput>) {
    return this.crm.deleteSegment(args.id);
  }

  @McpTool({
    name: 'crm_list_contacts_in_segment',
    title: 'CRM: List contacts in segment',
    description:
      'Resolve a segment to its current contacts. ALWAYS excludes suppressed contacts (do_not_contact OR unsubscribed) AND contacts without a recorded lawful basis (consent_lawful_basis IS NULL). Use this — not crm_list_contacts — to materialize an outreach audience: the suppression and consent floors are non-overridable here.',
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ListContactsInSegmentInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listContactsInSegment(args: z.infer<typeof ListContactsInSegmentInput>) {
    return this.crm.listContactsInSegment(args);
  }

  @McpTool({
    name: 'crm_set_contact_consent',
    title: 'CRM: Set contact consent',
    description:
      'Record the lawful basis and source for contacting this person. Required before they can appear in any outreach segment. `lawfulBasis` is one of `consent`, `legitimate_interest`, or `contract`. `source` is a short label (e.g. "imported-2026-q2", "web-form-trial-signup", "event-attendee-summit-2025"). Logs a CRM activity for audit.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: SetContactConsentInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  setContactConsent(args: z.infer<typeof SetContactConsentInput>) {
    return this.crm.setContactConsent(args);
  }

  @McpTool({
    name: 'crm_list_address_deliverability',
    title: 'CRM: List address deliverability',
    description:
      "List email addresses this org can no longer reach, newest state change first. Deliverability is separate from consent: `undeliverable` means mail bounces or is rejected, not that the person opted out. Each row carries the state (`valid`, `soft_failing`, `undeliverable`), the rule that set it (`hard_bounce`, `smtp_rejected`, `delivery_dead`, `no_reply_notice`, `repeated_soft_failure`, `manual`), the evidence, and how many failures have been seen. Defaults to everything that is not `valid`.",
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: ListAddressDeliverabilityInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  listAddressDeliverability(args: z.infer<typeof ListAddressDeliverabilityInput>) {
    return this.deliverability.list(args);
  }

  @McpTool({
    name: 'crm_set_address_deliverability',
    title: 'CRM: Set address deliverability',
    description:
      "Record whether mail can reach an email address. `state: \"undeliverable\"` stops outreach sending to it — use when a bounce, a mailbox-closed notice, or the person's colleague tells you the address is dead. `state: \"valid\"` reopens it and zeroes the failure count — use once the address is corrected or the mailbox is confirmed working. This is a statement about the address, not about permission: it neither records an opt-out nor suppresses the contact on other channels, and consent is unchanged either way. `note` is short prose saying what you saw.",
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: SetAddressDeliverabilityInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  setAddressDeliverability(args: z.infer<typeof SetAddressDeliverabilityInput>) {
    return this.deliverability.setState(args);
  }

  @McpTool({
    name: 'crm_export',
    title: 'CRM: Export data',
    description:
      "Export this org's CRM (pipelines and stages, segments, companies, contacts, deals, activities, and relationships) as a portable JSON payload. Pair with `crm_import` on another Munin server to move a CRM between self-hosted and cloud. Feed the returned `records` straight into `crm_import`.",
    audiences: ['admin'],
    scopes: ['crm:read'],
    input: EmptyInput,
    readOnlyHint: true,
    destructiveHint: false,
  })
  exportCrm() {
    return this.crm.exportCrm();
  }

  @McpTool({
    name: 'crm_import',
    title: 'CRM: Import data',
    description:
      'Import CRM `records` produced by `crm_export` (typically from another Munin server). Records are imported in dependency order (pipelines → segments → companies → contacts → deals → activities → relationships). Pipelines are upserted by slug, segments by name, companies by domain (else name), and contacts by email — so re-running is idempotent. Deals, activities, and relationships get fresh ids each run with their parents resolved through the `idMap`. Returns counts and an `idMap` (source id → id on this server); pass that `idMap` back into later imports so dependent records resolve their parents.',
    audiences: ['admin'],
    scopes: ['crm:write'],
    input: CrmImportInput,
    readOnlyHint: false,
    destructiveHint: true,
  })
  importCrm(args: z.infer<typeof CrmImportInput>) {
    return this.crm.importCrm(toCrmExportData(args.records), args.idMap);
  }
}

function toCrmExportData(records: z.infer<typeof CrmImportInput>['records']) {
  return {
    pipelines: records.pipelines,
    segments: records.segments.map((s) => ({ ...s, description: s.description ?? null })),
    companies: records.companies.map((c) => ({ ...c, domain: c.domain ?? null })),
    contacts: records.contacts.map((c) => ({
      ...c,
      companyId: c.companyId ?? null,
      name: c.name ?? null,
      email: c.email ?? null,
      phone: c.phone ?? null,
      title: c.title ?? null,
      address: c.address ?? null,
    })),
    deals: records.deals.map((d) => ({
      ...d,
      amountCents: d.amountCents ?? null,
      currency: d.currency ?? null,
      primaryContactId: d.primaryContactId ?? null,
      companyId: d.companyId ?? null,
      expectedCloseAt: d.expectedCloseAt ?? null,
    })),
    activities: records.activities.map((a) => ({
      ...a,
      subject: a.subject ?? null,
      body: a.body ?? null,
      contactId: a.contactId ?? null,
      companyId: a.companyId ?? null,
      dealId: a.dealId ?? null,
      dueAt: a.dueAt ?? null,
      completedAt: a.completedAt ?? null,
    })),
    relationships: records.relationships.map((r) => ({
      ...r,
      startedAt: r.startedAt ?? null,
      endedAt: r.endedAt ?? null,
    })),
  };
}
