import { Body, Controller, HttpCode, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { AdmitMcpToken, AuthGuard } from '../../common/auth/auth.guard.ts';
import { TenancyInterceptor } from '../../common/tenancy/tenancy.interceptor.ts';
import { PUSH_ENVIRONMENTS, PUSH_KINDS, PUSH_PLATFORMS } from './push.constants.ts';
import { PushService, type PushRegistration } from './push.service.ts';

const APNS_TOKEN = /^[0-9a-fA-F]{64,200}$/;
const deviceToken = z.string().regex(/^[0-9A-Za-z_:-]{20,1024}$/);

class RegisterPushDeviceDto extends createZodDto(
  z
    .object({
      platform: z.enum(PUSH_PLATFORMS).default('ios'),
      token: deviceToken,
      environment: z.enum(PUSH_ENVIRONMENTS).default('production'),
      kinds: z.array(z.enum(PUSH_KINDS)).min(1).max(PUSH_KINDS.length),
    })
    .refine(({ platform, token }) => platform !== 'ios' || APNS_TOKEN.test(token), {
      path: ['token'],
      message: 'not an APNs device token',
    }),
) {}

class UnregisterPushDeviceDto extends createZodDto(z.object({ token: deviceToken })) {}

@Controller('v1/push/devices')
@AdmitMcpToken()
@UseGuards(AuthGuard)
@UseInterceptors(TenancyInterceptor)
export class PushController {
  constructor(private readonly service: PushService) {}

  @Post()
  @HttpCode(200)
  register(@Body() body: RegisterPushDeviceDto): Promise<PushRegistration> {
    return this.service.register(body);
  }

  @Post('unregister')
  @HttpCode(200)
  unregister(@Body() body: UnregisterPushDeviceDto): Promise<{ registered: false }> {
    return this.service.unregister(body.token);
  }
}
