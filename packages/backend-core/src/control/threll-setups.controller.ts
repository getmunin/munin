import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import {
  SaveThrellSetupBody as SaveThrellSetupSchema,
  ThrellToolsBody as ThrellToolsSchema,
  ThrellWorkersBody as ThrellWorkersSchema,
  type ThrellSetupDto,
  type ThrellSetupStatusDto,
  type ThrellToolsDto,
  type ThrellWorkersDto,
} from '@getmunin/types';
import { AuthGuard } from '../common/auth/auth.guard.ts';
import { ControlPlaneGuard } from '../common/auth/control-plane.guard.ts';
import { AuditInterceptor } from '../common/audit/audit.interceptor.ts';
import { TenancyInterceptor } from '../common/tenancy/tenancy.interceptor.ts';
import { ThrellSetupService } from '../modules/conv/threll/threll-setup.service.ts';
import { RequireRole } from './role.decorator.ts';
import { RoleGuard } from './role.guard.ts';

class ThrellWorkersBody extends createZodDto(ThrellWorkersSchema) {}

class ThrellToolsBody extends createZodDto(ThrellToolsSchema) {}

class SaveThrellSetupBody extends createZodDto(SaveThrellSetupSchema) {}

@Controller('v1/threll')
@UseGuards(AuthGuard, ControlPlaneGuard, RoleGuard)
@UseInterceptors(TenancyInterceptor, AuditInterceptor)
@RequireRole('owner', 'admin')
export class ThrellSetupsController {
  constructor(private readonly setups: ThrellSetupService) {}

  @Get('setups')
  async list(): Promise<{ setups: ThrellSetupDto[] }> {
    return { setups: await this.setups.list() };
  }

  @Post('workers')
  @HttpCode(200)
  listWorkers(@Body() input: ThrellWorkersBody): Promise<ThrellWorkersDto> {
    return this.setups.listWorkers(input);
  }

  @Post('tools')
  @HttpCode(200)
  listTools(@Body() input: ThrellToolsBody): Promise<ThrellToolsDto> {
    return this.setups.listTools(input);
  }

  @Get('setups/:id/status')
  status(@Param('id') id: string): Promise<ThrellSetupStatusDto> {
    return this.setups.status(id);
  }

  @Put('setups/:id')
  save(@Param('id') id: string, @Body() input: SaveThrellSetupBody): Promise<ThrellSetupDto> {
    return this.setups.save(id, input);
  }

  @Delete('setups/:id')
  remove(@Param('id') id: string): Promise<{ removed: true; id: string; revoked: boolean }> {
    return this.setups.remove(id);
  }
}
