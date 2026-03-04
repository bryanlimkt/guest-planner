import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';
import { SupabaseAuthGuard } from './supabase-auth.guard';

type AuthenticatedRequest = Request & {
  user: {
    tenantId: string;
  };
};

type CreateTenantBody = {
  tenantId: string;
  password: string;
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Post('login')
  @Public()
  @UseGuards(SupabaseAuthGuard)
  login(@Req() req: AuthenticatedRequest) {
    return this.authService.login(req.user);
  }

  @Post('tenant')
  async createTenant(
    @Headers('admin_key') adminKey: string | undefined,
    @Body() body: CreateTenantBody,
  ) {
    const configuredAdminKey = this.configService.get<string>('ADMIN_KEY');
    if (!configuredAdminKey || adminKey !== configuredAdminKey) {
      throw new UnauthorizedException('Invalid ADMIN_KEY');
    }

    return this.authService.createTenant(body.tenantId, body.password);
  }
}
