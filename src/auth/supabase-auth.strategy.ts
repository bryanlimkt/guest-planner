import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { AuthService } from './auth.service';

@Injectable()
export class SupabaseAuthStrategy extends PassportStrategy(
  Strategy,
  'supabase-auth',
) {
  constructor(private readonly authService: AuthService) {
    super({
      usernameField: 'tenantId',
      passwordField: 'password',
    });
  }

  async validate(tenantIdentifier: string, password: string) {
    const tenant = await this.authService.validateTenantCredentials(
      tenantIdentifier,
      password,
    );

    if (!tenant) {
      throw new UnauthorizedException('Invalid tenant credentials');
    }

    return tenant;
  }
}
