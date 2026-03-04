import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { compare, hash } from 'bcryptjs';
import { TenantRecord } from '../tenant/tenant-record.interface';

@Injectable()
export class AuthService {
  private readonly supabaseClient: SupabaseClient | null;

  constructor(private readonly jwtService: JwtService) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    this.supabaseClient =
      supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
  }

  async validateTenantCredentials(tenantId: string, password: string) {
    if (!this.supabaseClient) {
      return null;
    }

    const { data, error } = await this.supabaseClient
      .from('tenants')
      .select('id,password_hash')
      .eq('id', tenantId)
      .limit(1)
      .maybeSingle<TenantRecord>();

    if (error || !data || !data.password_hash) {
      return null;
    }

    const passwordMatches = await compare(password, data.password_hash);
    if (!passwordMatches) {
      return null;
    }

    return { tenantId: data.id };
  }

  login(user: { tenantId: string }) {
    return {
      accessToken: this.jwtService.sign({
        sub: user.tenantId,
        tenantId: user.tenantId,
      }),
    };
  }

  async createTenant(tenantId: string, password: string) {
    if (!this.supabaseClient) {
      throw new InternalServerErrorException('Supabase client is not configured');
    }

    if (!tenantId || !password) {
      throw new BadRequestException('tenantId and password are required');
    }

    const passwordHash = await hash(password, 10);
    const { data, error } = await this.supabaseClient
      .from('tenants')
      .insert({
        id: tenantId,
        password_hash: passwordHash,
      })
      .select('id')
      .limit(1)
      .maybeSingle<{ id: string }>();

    if (error?.code === '23505') {
      throw new ConflictException('Tenant already exists');
    }

    if (error || !data) {
      throw new InternalServerErrorException('Failed to create tenant');
    }

    return { tenantId: data.id };
  }
}
