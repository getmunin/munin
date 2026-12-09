import { Module } from '@nestjs/common';
import { AddressDeliverabilityService } from './address-deliverability.service.ts';
import { CrmService } from './crm.service.ts';
import { CrmAdminTools } from './crm.tools.ts';
import { CrmSelfServiceTools } from './crm.self-service.tools.ts';
import { ContactDirectoryService } from './contact-directory.service.ts';
import { ContactProfileService } from './contact-profile.service.ts';
import { ContactTimelineService } from './contact-timeline.service.ts';

@Module({
  providers: [
    AddressDeliverabilityService,
    CrmService,
    ContactDirectoryService,
    ContactProfileService,
    ContactTimelineService,
    CrmAdminTools,
    CrmSelfServiceTools,
  ],
  exports: [
    AddressDeliverabilityService,
    CrmService,
    ContactDirectoryService,
    ContactProfileService,
    ContactTimelineService,
  ],
})
export class CrmModule {}
