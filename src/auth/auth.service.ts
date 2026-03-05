import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { compare, hash } from 'bcryptjs';
import { generate } from 'random-words';
import { validate } from 'uuid';
import { ITenant } from '../tenant/tenant.interface';

@Injectable()
export class AuthService {
  private readonly supabaseClient: SupabaseClient | null;

  constructor(private readonly jwtService: JwtService) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    this.supabaseClient =
      supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
  }

  async validateTenantCredentials(tenantIdentifier: string, password: string) {
    if (!this.supabaseClient) {
      return null;
    }

    const normalizedIdentifier = tenantIdentifier.trim();
    const tenantsQuery = this.supabaseClient
      .from('tenants')
      .select('id,password_hash,easy_identifier')
      .limit(1);

    const { data, error } = validate(normalizedIdentifier)
      ? await tenantsQuery.eq('id', normalizedIdentifier).maybeSingle<ITenant>()
      : await tenantsQuery
          .eq('easy_identifier', normalizedIdentifier.toLowerCase())
          .maybeSingle<ITenant>();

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

  async createTenant(password: string) {
    if (!this.supabaseClient) {
      throw new InternalServerErrorException('Supabase client is not configured');
    }

    if (!password) {
      throw new BadRequestException('password is required');
    }

    const passwordHash = await hash(password, 10);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const easyIdentifier = this.generateEasyIdentifier();
      const { data, error } = await this.supabaseClient
        .from('tenants')
        .insert({
          password_hash: passwordHash,
          easy_identifier: easyIdentifier,
        })
        .select('id,easy_identifier')
        .limit(1)
        .maybeSingle<Pick<ITenant, 'id' | 'easy_identifier'>>();

      if (this.isDuplicateEasyIdentifierError(error)) {
        continue;
      }

      if (error || !data) {
        throw new InternalServerErrorException('Failed to create tenant');
      }

      return {
        tenantId: data.id,
        easyIdentifier: data.easy_identifier,
      };
    }

    throw new InternalServerErrorException('Failed to generate unique easy identifier');
  }

  private generateEasyIdentifier() {
    return generate({
      exactly: 2,
      join: '-',
      formatter: (word) => word.toLowerCase(),
    });
  }

  private isDuplicateEasyIdentifierError(error: { code?: string; details?: string } | null) {
    return (
      error?.code === '23505' &&
      (error.details ?? '').toLowerCase().includes('(easy_identifier)')
    );
  }
}
