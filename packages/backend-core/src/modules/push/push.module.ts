import { Inject, Module, OnModuleInit } from '@nestjs/common';
import { WebhookDispatcher } from '@getmunin/core';
import { ApnsClient } from './apns.client.ts';
import { FcmClient } from './fcm.client.ts';
import { PushController } from './push.controller.ts';
import { PushEventSink } from './push-event.sink.ts';
import { PushService } from './push.service.ts';
import { PushWorker } from './push.worker.ts';

@Module({
  controllers: [PushController],
  providers: [ApnsClient, FcmClient, PushEventSink, PushService, PushWorker],
})
export class PushModule implements OnModuleInit {
  constructor(
    @Inject(WebhookDispatcher) private readonly dispatcher: WebhookDispatcher,
    @Inject(PushEventSink) private readonly sink: PushEventSink,
  ) {}

  onModuleInit(): void {
    this.dispatcher.registerSink(this.sink);
  }
}
