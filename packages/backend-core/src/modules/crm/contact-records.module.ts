import { Module } from '@nestjs/common';
import { CrmModule } from './crm.module.ts';
import { ConnectorsModule } from '../connectors/connectors.module.ts';
import { CommerceModule } from '../commerce/commerce.module.ts';
import { BookingsModule } from '../bookings/bookings.module.ts';
import { ContactRecordsService } from './contact-records.service.ts';

@Module({
  imports: [CrmModule, ConnectorsModule, CommerceModule, BookingsModule],
  providers: [ContactRecordsService],
  exports: [ContactRecordsService],
})
export class ContactRecordsModule {}
