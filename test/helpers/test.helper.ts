import { JwtService } from '@nestjs/jwt';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { IGuest } from '../../src/guest/guest.interface';

export function createTestJwt(tenantId: string) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is required to create a test JWT');
  }

  const jwtService = new JwtService({
    secret: jwtSecret,
  });

  return jwtService.sign({
    sub: tenantId,
    tenantId,
  });
}

export function createSupabaseAdminClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for e2e tests');
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey);
}

export async function cleanupTenantGuests(supabaseAdmin: SupabaseClient, tenantId: string) {
  const { error: clearPaxError } = await supabaseAdmin
    .from('guests')
    .update({ additional_pax_of: null })
    .eq('tenant_id', tenantId);
  if (clearPaxError) {
    throw new Error(`Failed to clear additional pax links: ${clearPaxError.message}`);
  }

  const { error: deleteGuestsError } = await supabaseAdmin
    .from('guests')
    .delete()
    .eq('tenant_id', tenantId);
  if (deleteGuestsError) {
    throw new Error(`Failed to clean test guests: ${deleteGuestsError.message}`);
  }
}

export async function upsertTestTenant(
  supabaseAdmin: SupabaseClient,
  tenantId: string,
  easyIdentifier: string,
) {
  const { error: tenantError } = await supabaseAdmin.from('tenants').upsert(
    {
      id: tenantId,
      password_hash: null,
      easy_identifier: easyIdentifier,
    },
    { onConflict: 'id' },
  );

  if (tenantError) {
    throw new Error(`Failed to upsert test tenant: ${tenantError.message}`);
  }
}

export async function resetTenantData(params: {
  supabaseAdmin: SupabaseClient;
  tenantId: string;
  easyIdentifier: string;
  initialGuests?: IGuest[];
}) {
  const { supabaseAdmin, tenantId, easyIdentifier, initialGuests } = params;

  await upsertTestTenant(supabaseAdmin, tenantId, easyIdentifier);
  await cleanupTenantGuests(supabaseAdmin, tenantId);

  if (initialGuests && initialGuests.length > 0) {
    const { error: insertGuestsError } = await supabaseAdmin.from('guests').insert(initialGuests);
    if (insertGuestsError) {
      throw new Error(`Failed to seed guests: ${insertGuestsError.message}`);
    }
  }
}

export async function cleanupTenantData(supabaseAdmin: SupabaseClient, tenantId: string) {
  await cleanupTenantGuests(supabaseAdmin, tenantId);

  const { error: deleteTenantError } = await supabaseAdmin
    .from('tenants')
    .delete()
    .eq('id', tenantId);
  if (deleteTenantError) {
    throw new Error(`Failed to clean test tenant: ${deleteTenantError.message}`);
  }
}
