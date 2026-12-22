import { Headers, HttpCode, Post } from '@nestjs/common';
import { PublicController } from '../common/auth/auth.guard.ts';
import { VerificationFinishedService } from '../modules/conv/verification-finished.service.ts';

@PublicController('v1/public/connectors', { throttle: true })
export class ConnectorVerificationController {
  constructor(private readonly verifications: VerificationFinishedService) {}

  @Post('verification-finished')
  @HttpCode(200)
  finished(@Headers('authorization') authorization?: string): Promise<{ recorded: boolean }> {
    return this.verifications.finish(/^Bearer (\S+)$/i.exec(authorization ?? '')?.[1] ?? '');
  }
}
