import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { validate } from 'uuid';
import { FamilySide } from './guest.entity';
import { IGuest } from './guest.interface';

type GuestStats = {
  BRIDE: {
    arrived: number;
    total: number;
  };
  GROOM: {
    arrived: number;
    total: number;
  };
  TOTAL: {
    arrived: number;
    total: number;
  };
};

@Injectable()
export class GuestService {
  private readonly supabaseClient: SupabaseClient | null;

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    this.supabaseClient =
      supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
  }

  async getGuests(
    tenantId: string,
    filters: {
      name?: string;
      additionalPaxOfGuestUuid?: string;
      tableNumber?: string;
      familySide?: FamilySide | string;
      isPresent?: string;
    },
  ) {
    if (!this.supabaseClient) {
      throw new InternalServerErrorException('Supabase client is not configured');
    }
    const normalizedTenantId = await this.validateTenantId(tenantId);

    let query = this.supabaseClient.from('guests').select('*').eq('tenant_id', normalizedTenantId);

    const normalizedName = filters.name?.trim();
    if (normalizedName) {
      query = query.ilike('name', `%${normalizedName}%`);
    }

    const additionalPaxOfGuestUuid = filters.additionalPaxOfGuestUuid?.trim();
    if (additionalPaxOfGuestUuid) {
      if (!validate(additionalPaxOfGuestUuid)) {
        throw new BadRequestException('additionalPaxOfGuestUuid must be a valid UUID');
      }
      query = query.eq('additional_pax_of', additionalPaxOfGuestUuid);
    }

    const tableNumberInput = filters.tableNumber?.trim();
    if (tableNumberInput) {
      const parsedTableNumber = Number.parseInt(tableNumberInput, 10);
      if (!Number.isInteger(parsedTableNumber)) {
        throw new BadRequestException('tableNumber must be a valid integer');
      }
      query = query.eq('table_number', parsedTableNumber);
    }

    const normalizedFamilySide = this.normalizeFamilySide(filters.familySide);
    if (normalizedFamilySide) {
      query = query.eq('family_side', normalizedFamilySide);
    }

    const normalizedIsPresent = this.normalizeIsPresent(filters.isPresent);
    if (normalizedIsPresent !== undefined) {
      query = query.eq('is_present', normalizedIsPresent);
    }

    const { data, error } = await query.order('table_number', { ascending: true }).order('name', {
      ascending: true,
    });

    if (error) {
      throw new InternalServerErrorException('Failed to fetch guests');
    }

    return (data ?? []) as IGuest[];
  }

  async getGuestStats(tenantId: string): Promise<GuestStats> {
    if (!this.supabaseClient) {
      throw new InternalServerErrorException('Supabase client is not configured');
    }
    const normalizedTenantId = await this.validateTenantId(tenantId);

    const { data, error } = await this.supabaseClient
      .from('guests')
      .select('family_side,is_present')
      .eq('tenant_id', normalizedTenantId);

    if (error) {
      throw new InternalServerErrorException('Failed to fetch guest stats');
    }

    const guests = (data ?? []) as Array<Pick<IGuest, 'family_side' | 'is_present'>>;
    const stats: GuestStats = {
      BRIDE: { arrived: 0, total: 0 },
      GROOM: { arrived: 0, total: 0 },
      TOTAL: { arrived: 0, total: 0 },
    };

    guests.forEach((guest) => {
      if (guest.family_side === FamilySide.BRIDE || guest.family_side === FamilySide.GROOM) {
        stats[guest.family_side].total += 1;
        if (guest.is_present) {
          stats[guest.family_side].arrived += 1;
        }
      }

      stats.TOTAL.total += 1;
      if (guest.is_present) {
        stats.TOTAL.arrived += 1;
      }
    });

    return stats;
  }

  async updateGuest(
    tenantId: string,
    guestId: string,
    updates: {
      tableNumber?: number | string;
      isPresent?: boolean;
    },
  ) {
    if (!this.supabaseClient) {
      throw new InternalServerErrorException('Supabase client is not configured');
    }
    const normalizedTenantId = await this.validateTenantId(tenantId);

    if (!validate(guestId)) {
      throw new BadRequestException('guestId must be a valid UUID');
    }

    const payload: Record<string, number | boolean> = {};

    if (updates.tableNumber !== undefined) {
      const parsedTableNumber =
        typeof updates.tableNumber === 'string'
          ? Number.parseInt(updates.tableNumber.trim(), 10)
          : updates.tableNumber;

      if (!Number.isInteger(parsedTableNumber)) {
        throw new BadRequestException('tableNumber must be a valid integer');
      }

      payload.table_number = parsedTableNumber;
    }

    if (updates.isPresent !== undefined) {
      if (typeof updates.isPresent !== 'boolean') {
        throw new BadRequestException('isPresent must be a boolean');
      }
      payload.is_present = updates.isPresent;
    }

    if (Object.keys(payload).length === 0) {
      throw new BadRequestException('Provide tableNumber and/or isPresent to update');
    }

    const { data, error } = await this.supabaseClient
      .from('guests')
      .update(payload)
      .eq('id', guestId)
      .eq('tenant_id', normalizedTenantId)
      .select('*')
      .limit(1)
      .maybeSingle<IGuest>();

    if (error) {
      throw new InternalServerErrorException('Failed to update guest');
    }

    if (!data) {
      throw new NotFoundException('Guest not found');
    }

    return data;
  }

  async deleteGuests(tenantId: string) {
    if (!this.supabaseClient) {
      throw new InternalServerErrorException('Supabase client is not configured');
    }
    const normalizedTenantId = await this.validateTenantId(tenantId);

    const { data, error } = await this.supabaseClient
      .from('guests')
      .delete()
      .eq('tenant_id', normalizedTenantId)
      .select('id');

    if (error) {
      throw new InternalServerErrorException('Failed to delete guests');
    }

    return {
      deleted: data?.length ?? 0,
    };
  }

  private normalizeFamilySide(familySide?: FamilySide | string) {
    if (!familySide) {
      return undefined;
    }

    const normalized = familySide.toString().trim().toUpperCase();
    if (normalized === FamilySide.BRIDE || normalized === FamilySide.GROOM) {
      return normalized;
    }

    throw new BadRequestException('familySide must be BRIDE or GROOM');
  }

  private normalizeIsPresent(isPresent?: string) {
    if (isPresent === undefined) {
      return undefined;
    }

    const normalized = isPresent.toString().trim().toLowerCase();
    if (normalized === 'true') {
      return true;
    }

    if (normalized === 'false') {
      return false;
    }

    throw new BadRequestException('isPresent must be true or false');
  }

  private async validateTenantId(tenantId: string) {
    const normalizedTenantId = tenantId?.trim();
    if (!normalizedTenantId) {
      throw new BadRequestException('tenant_id is required');
    }

    if (!validate(normalizedTenantId)) {
      throw new BadRequestException('tenant_id must be a valid UUID');
    }

    const { data, error } = await this.supabaseClient!
      .from('tenants')
      .select('id')
      .eq('id', normalizedTenantId)
      .limit(1)
      .maybeSingle<{ id: string }>();

    if (error) {
      throw new InternalServerErrorException('Failed to validate tenant');
    }

    if (!data) {
      throw new NotFoundException('Tenant not found');
    }

    return normalizedTenantId;
  }
}
