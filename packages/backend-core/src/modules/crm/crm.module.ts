import { Module } from '@nestjs/common';
import { AddressDeliverabilityService } from './address-deliverability.service.ts';
import { CrmService } from './crm.service.ts';
import { CrmAdminTools } from './crm.tools.ts';
import { CrmSelfServiceTools } from './crm.self-service.tools.ts';
import { ContactDirectoryService } from './contact-directory.service.ts';

@Module({
  providers: [
    AddressDeliverabilityService,
    CrmService,
    ContactDirectoryService,
    CrmAdminTools,
    CrmSelfServiceTools,
  ],
  exports: [AddressDeliverabilityService, CrmService, ContactDirectoryService],
})
export class CrmModule {}
