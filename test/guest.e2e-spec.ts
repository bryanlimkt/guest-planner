import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SupabaseClient } from '@supabase/supabase-js';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { IGuest } from '../src/guest/guest.interface';
import {
  cleanupTenantData,
  createTestJwt,
  createSupabaseAdminClient,
  resetTenantData,
  upsertTestTenant,
} from './helpers/test.helper';

// guests.tenant_id is a UUID in the current schema, so the e2e tenant id must be UUID format.
const TEST_TENANT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const GUEST_IDS = {
  alice: '11111111-1111-4111-8111-111111111111',
  bob: '22222222-2222-4222-8222-222222222222',
  charlie: '33333333-3333-4333-8333-333333333333',
};
const OTHER_TENANT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const OTHER_TENANT_GUEST_ID = '44444444-4444-4444-8444-444444444444';
const MISSING_TENANT_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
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
    supabaseAdmin = createSupabaseAdminClient();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    authToken = createTestJwt(TEST_TENANT_ID);
  });

  beforeEach(async () => {
    await cleanupTenantData(supabaseAdmin, OTHER_TENANT_ID);

    await resetTenantData({
      supabaseAdmin,
      tenantId: TEST_TENANT_ID,
      easyIdentifier: 'test-tenant-1',
      initialGuests,
    });
  });

  afterAll(async () => {
    await cleanupTenantData(supabaseAdmin, TEST_TENANT_ID);
    await cleanupTenantData(supabaseAdmin, OTHER_TENANT_ID);
    await app.close();
  });

  it('GET /guests filters by name, additional pax guest uuid, table number, family side, and isPresent', async () => {
    const byName = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ name: 'alice' })
      .expect(200);
    expect(byName.body).toHaveLength(1);
    expect(byName.body[0].id).toBe(GUEST_IDS.alice);

    const byAdditionalPax = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ additionalPaxOfGuestUuid: GUEST_IDS.alice })
      .expect(200);
    expect(byAdditionalPax.body).toHaveLength(1);
    expect(byAdditionalPax.body[0].id).toBe(GUEST_IDS.charlie);

    const byTable = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ tableNumber: '2' })
      .expect(200);
    expect(byTable.body).toHaveLength(1);
    expect(byTable.body[0].id).toBe(GUEST_IDS.bob);

    const byFamilySide = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ familySide: 'bride' })
      .expect(200);
    expect(byFamilySide.body).toHaveLength(2);
    expect(byFamilySide.body.map((guest: IGuest) => guest.id)).toEqual([
      GUEST_IDS.alice,
      GUEST_IDS.charlie,
    ]);

    const byFamilySideAndName = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ familySide: 'bride', name: 'charlie' })
      .expect(200);
    expect(byFamilySideAndName.body).toHaveLength(1);
    expect(byFamilySideAndName.body[0].id).toBe(GUEST_IDS.charlie);

    await request(app.getHttpServer())
      .put(`/guests/${GUEST_IDS.alice}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ isPresent: true })
      .expect(200);

    const byIsPresent = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ isPresent: 'true' })
      .expect(200);
    expect(byIsPresent.body).toHaveLength(1);
    expect(byIsPresent.body[0].id).toBe(GUEST_IDS.alice);
  });

  it('GET /guests filters by isPresent', async () => {
    await request(app.getHttpServer())
      .put(`/guests/${GUEST_IDS.alice}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ isPresent: true })
      .expect(200);

    const presentGuests = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ isPresent: 'true' })
      .expect(200);
    expect(presentGuests.body).toHaveLength(1);
    expect(presentGuests.body[0].id).toBe(GUEST_IDS.alice);
    expect(presentGuests.body[0].is_present).toBe(true);

    const absentGuests = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ isPresent: 'false' })
      .expect(200);
    expect(absentGuests.body).toHaveLength(2);
    expect(absentGuests.body.map((guest: IGuest) => guest.id)).toEqual([
      GUEST_IDS.charlie,
      GUEST_IDS.bob,
    ]);
    expect(absentGuests.body.every((guest: IGuest) => guest.is_present === false)).toBe(true);
  });

  it('PUT /guests/:guestId updates isPresent', async () => {
    const response = await request(app.getHttpServer())
      .put(`/guests/${GUEST_IDS.alice}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ isPresent: true })
      .expect(200);

    expect(response.body.id).toBe(GUEST_IDS.alice);
    expect(response.body.is_present).toBe(true);

    const getAfterUpdate = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ name: 'alice' })
      .expect(200);

    expect(getAfterUpdate.body).toHaveLength(1);
    expect(getAfterUpdate.body[0].id).toBe(GUEST_IDS.alice);
    expect(getAfterUpdate.body[0].is_present).toBe(true);
  });

  it('PUT /guests/:guestId updates table number', async () => {
    const response = await request(app.getHttpServer())
      .put(`/guests/${GUEST_IDS.bob}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ tableNumber: 7 })
      .expect(200);

    expect(response.body.id).toBe(GUEST_IDS.bob);
    expect(response.body.table_number).toBe(7);

    const getAfterUpdate = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .query({ name: 'bob' })
      .expect(200);

    expect(getAfterUpdate.body).toHaveLength(1);
    expect(getAfterUpdate.body[0].id).toBe(GUEST_IDS.bob);
    expect(getAfterUpdate.body[0].table_number).toBe(7);
  });

  it('GET /guests/stats returns arrived and total counts by side and total', async () => {
    await request(app.getHttpServer())
      .put(`/guests/${GUEST_IDS.alice}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ isPresent: true })
      .expect(200);

    const response = await request(app.getHttpServer())
      .get('/guests/stats')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(response.body).toEqual({
      BRIDE: {
        arrived: 1,
        total: 2,
      },
      GROOM: {
        arrived: 0,
        total: 1,
      },
      TOTAL: {
        arrived: 1,
        total: 3,
      },
    });
  });

  it('DELETE /guests deletes only guests for authenticated tenant', async () => {
    await upsertTestTenant(supabaseAdmin, OTHER_TENANT_ID, 'other-tenant-1');

    const { error: insertOtherGuestError } = await supabaseAdmin.from('guests').insert({
      id: OTHER_TENANT_GUEST_ID,
      name: 'Other Tenant Guest',
      table_number: 9,
      tenant_id: OTHER_TENANT_ID,
      additional_pax_of: null,
      is_present: false,
      is_primary_guest: true,
      parking_coupon: 0,
      family_side: 'GROOM',
      comments: null,
    });
    if (insertOtherGuestError) {
      throw new Error(`Failed to seed other tenant guest: ${insertOtherGuestError.message}`);
    }

    const deleteResponse = await request(app.getHttpServer())
      .delete('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(deleteResponse.body).toEqual({ deleted: 3 });

    const thisTenantGuests = await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);
    expect(thisTenantGuests.body).toHaveLength(0);

    const { data: otherTenantGuests, error: otherTenantGuestsError } = await supabaseAdmin
      .from('guests')
      .select('id')
      .eq('tenant_id', OTHER_TENANT_ID);
    if (otherTenantGuestsError) {
      throw new Error(`Failed to fetch other tenant guests: ${otherTenantGuestsError.message}`);
    }

    expect(otherTenantGuests).toHaveLength(1);
    expect(otherTenantGuests?.[0].id).toBe(OTHER_TENANT_GUEST_ID);
  });

  it('fails fast when tenant does not exist in tenants table', async () => {
    const missingTenantToken = createTestJwt(MISSING_TENANT_ID);

    await request(app.getHttpServer())
      .get('/guests')
      .set('Authorization', `Bearer ${missingTenantToken}`)
      .expect(404);
  });

});
