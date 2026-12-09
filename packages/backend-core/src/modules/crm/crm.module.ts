import { Module } from '@nestjs/common';
import { AddressDeliverabilityService } from './address-deliverability.service.ts';
import { CrmService } from './crm.service.ts';
import { CrmAdminTools } from './crm.tools.ts';
import { CrmSelfServiceTools } from './crm.self-service.tools.ts';
import { ContactDirectoryService } from './contact-directory.service.ts';
import { ContactProfileService } from './contact-profile.service.ts';

@Module({
  providers: [
    AddressDeliverabilityService,
    CrmService,
    ContactDirectoryService,
    ContactProfileService,
    CrmAdminTools,
    CrmSelfServiceTools,
  ],
  exports: [
    AddressDeliverabilityService,
    CrmService,
    ContactDirectoryService,
    ContactProfileService,
  ],
})
export class CrmModule {}
