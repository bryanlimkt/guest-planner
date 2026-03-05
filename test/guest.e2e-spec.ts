import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { IGuest } from '../src/guest/guest.interface';
import { createTestJwt } from './helpers/test-jwt.helper';

// guests.tenant_id is a UUID in the current schema, so the e2e tenant id must be UUID format.
const TEST_TENANT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const GUEST_IDS = {
  alice: '11111111-1111-4111-8111-111111111111',
  bob: '22222222-2222-4222-8222-222222222222',
  charlie: '33333333-3333-4333-8333-333333333333',
};
const TEST_JWT_SECRET = 'test-jwt-secret';

describe('Guest endpoints (e2e)', () => {
  let app: INestApplication;
  let authToken: string;
  let supabaseAdmin: SupabaseClient;

  const initialGuests: IGuest[] = [
    {
      id: GUEST_IDS.alice,
      name: 'Alice Bride',
      table_number: 1,
      tenant_id: TEST_TENANT_ID,
      additional_pax_of: null,
      is_present: false,
      is_primary_guest: true,
      parking_coupon: 0,
      family_side: 'BRIDE',
      comments: null,
    },
    {
      id: GUEST_IDS.bob,
      name: 'Bob Groom',
      table_number: 2,
      tenant_id: TEST_TENANT_ID,
      additional_pax_of: null,
      is_present: false,
      is_primary_guest: true,
      parking_coupon: 0,
      family_side: 'GROOM',
      comments: null,
    },
    {
      id: GUEST_IDS.charlie,
      name: 'Charlie Plus One',
      table_number: 1,
      tenant_id: TEST_TENANT_ID,
      additional_pax_of: GUEST_IDS.alice,
      is_present: false,
      is_primary_guest: false,
      parking_coupon: 0,
      family_side: 'BRIDE',
      comments: null,
    },
  ];

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for e2e tests');
    }

    supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    authToken = createTestJwt(TEST_TENANT_ID);
  });

  beforeEach(async () => {
    await resetTenantData();
  });

  afterAll(async () => {
    await cleanupTenantData();
    await app.close();
  });

  it('GET /guest filters by name, additional pax guest uuid, table number, and family side', async () => {
    const byName = await request(app.getHttpServer())
      .get('/guest')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ name: 'alice' })
      .expect(200);
    expect(byName.body).toHaveLength(1);
    expect(byName.body[0].id).toBe(GUEST_IDS.alice);

    const byAdditionalPax = await request(app.getHttpServer())
      .get('/guest')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ additionalPaxOfGuestUuid: GUEST_IDS.alice })
      .expect(200);
    expect(byAdditionalPax.body).toHaveLength(1);
    expect(byAdditionalPax.body[0].id).toBe(GUEST_IDS.charlie);

    const byTable = await request(app.getHttpServer())
      .get('/guest')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ tableNumber: '2' })
      .expect(200);
    expect(byTable.body).toHaveLength(1);
    expect(byTable.body[0].id).toBe(GUEST_IDS.bob);

    const byFamilySide = await request(app.getHttpServer())
      .get('/guest')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ familySide: 'bride' })
      .expect(200);
    expect(byFamilySide.body).toHaveLength(2);
    expect(byFamilySide.body.map((guest: IGuest) => guest.id)).toEqual([
      GUEST_IDS.alice,
      GUEST_IDS.charlie,
    ]);

    const byFamilySideAndName = await request(app.getHttpServer())
      .get('/guest')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ familySide: 'bride', name: 'charlie' })
      .expect(200);
    expect(byFamilySideAndName.body).toHaveLength(1);
    expect(byFamilySideAndName.body[0].id).toBe(GUEST_IDS.charlie);
  });

  it('PUT /guest/:guestId updates isPresent', async () => {
    const response = await request(app.getHttpServer())
      .put(`/guest/${GUEST_IDS.alice}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ isPresent: true })
      .expect(200);

    expect(response.body.id).toBe(GUEST_IDS.alice);
    expect(response.body.is_present).toBe(true);

    const getAfterUpdate = await request(app.getHttpServer())
      .get('/guest')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ name: 'alice' })
      .expect(200);

    expect(getAfterUpdate.body).toHaveLength(1);
    expect(getAfterUpdate.body[0].id).toBe(GUEST_IDS.alice);
    expect(getAfterUpdate.body[0].is_present).toBe(true);
  });

  it('PUT /guest/:guestId updates table number', async () => {
    const response = await request(app.getHttpServer())
      .put(`/guest/${GUEST_IDS.bob}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ tableNumber: 7 })
      .expect(200);

    expect(response.body.id).toBe(GUEST_IDS.bob);
    expect(response.body.table_number).toBe(7);

    const getAfterUpdate = await request(app.getHttpServer())
      .get('/guest')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ name: 'bob' })
      .expect(200);

    expect(getAfterUpdate.body).toHaveLength(1);
    expect(getAfterUpdate.body[0].id).toBe(GUEST_IDS.bob);
    expect(getAfterUpdate.body[0].table_number).toBe(7);
  });

  async function resetTenantData() {
    const { error: tenantError } = await supabaseAdmin.from('tenants').upsert(
      {
        id: TEST_TENANT_ID,
        password_hash: null,
        easy_identifier: 'test-tenant-1',
      },
      { onConflict: 'id' },
    );
    if (tenantError) {
      throw new Error(`Failed to upsert test tenant: ${tenantError.message}`);
    }

    await cleanupTenantGuests();

    const { error: insertGuestsError } = await supabaseAdmin.from('guests').insert(initialGuests);
    if (insertGuestsError) {
      throw new Error(`Failed to seed guests: ${insertGuestsError.message}`);
    }
  }

  async function cleanupTenantGuests() {
    const { error: clearPaxError } = await supabaseAdmin
      .from('guests')
      .update({ additional_pax_of: null })
      .eq('tenant_id', TEST_TENANT_ID);
    if (clearPaxError) {
      throw new Error(`Failed to clear additional pax links: ${clearPaxError.message}`);
    }

    const { error: deleteGuestsError } = await supabaseAdmin
      .from('guests')
      .delete()
      .eq('tenant_id', TEST_TENANT_ID);
    if (deleteGuestsError) {
      throw new Error(`Failed to clean test guests: ${deleteGuestsError.message}`);
    }
  }

  async function cleanupTenantData() {
    await cleanupTenantGuests();

    const { error: deleteTenantError } = await supabaseAdmin
      .from('tenants')
      .delete()
      .eq('id', TEST_TENANT_ID);
    if (deleteTenantError) {
      throw new Error(`Failed to clean test tenant: ${deleteTenantError.message}`);
    }
  }
});
