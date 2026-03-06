import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SupabaseClient } from '@supabase/supabase-js';
import * as path from 'path';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { IGuest } from '../src/guest/guest.interface';
import {
  cleanupTenantData,
  createTestJwt,
  createSupabaseAdminClient,
  resetTenantData,
} from './helpers/test.helper';

const TEST_TENANT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';

describe('File upload endpoint (e2e)', () => {
  let app: INestApplication;
  let authToken: string;
  let supabaseAdmin: SupabaseClient;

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
    await resetTenantData({
      supabaseAdmin,
      tenantId: TEST_TENANT_ID,
      easyIdentifier: 'test-tenant-upload',
    });
  });

  afterAll(async () => {
    await cleanupTenantData(supabaseAdmin, TEST_TENANT_ID);
    await app.close();
  });

  it('POST /file/guests/upload imports guests from excel template', async () => {
    const templatePath = path.resolve(process.cwd(), 'templates', 'guest-list.xlsx');

    const uploadResponse = await request(app.getHttpServer())
      .post('/file/guests/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', templatePath)
      .expect(201);

    expect(uploadResponse.body).toEqual({
      imported: 15,
      primaryGuests: 5,
      additionalPax: 10,
    });

    const { data: guests, error } = await supabaseAdmin
      .from('guests')
      .select('*')
      .eq('tenant_id', TEST_TENANT_ID);

    if (error) {
      throw new Error(`Failed to fetch uploaded guests: ${error.message}`);
    }

    const uploadedGuests = (guests ?? []) as IGuest[];
    expect(uploadedGuests).toHaveLength(15);
    expect(uploadedGuests.every((guest) => guest.tenant_id === TEST_TENANT_ID)).toBe(true);
    expect(uploadedGuests.every((guest) => guest.is_present === false)).toBe(true);
    expect(uploadedGuests.every((guest) => guest.comments === null)).toBe(true);

    const primaryGuests = uploadedGuests.filter((guest) => guest.is_primary_guest);
    const additionalPax = uploadedGuests.filter((guest) => !guest.is_primary_guest);
    expect(primaryGuests).toHaveLength(5);
    expect(additionalPax).toHaveLength(10);

    const primaryGuestIds = new Set(primaryGuests.map((guest) => guest.id));
    expect(primaryGuests.every((guest) => guest.additional_pax_of === null)).toBe(true);
    expect(
      additionalPax.every(
        (guest) => !!guest.additional_pax_of && primaryGuestIds.has(guest.additional_pax_of),
      ),
    ).toBe(true);
    expect(additionalPax.every((guest) => guest.parking_coupon === 0)).toBe(true);

    const countByName = uploadedGuests.reduce<Record<string, number>>((acc, guest) => {
      acc[guest.name] = (acc[guest.name] ?? 0) + 1;
      return acc;
    }, {});

    expect(countByName).toMatchObject({
      John: 1,
      Tim: 1,
      Tom: 2,
      Jim: 2,
      Jom: 1,
      Jennifer: 1,
      Jack: 1,
      Jill: 1,
      Claire: 1,
      Adam: 1,
      Man: 1,
      Mon: 1,
      Matt: 1,
    });

    const brideGuests = uploadedGuests.filter((guest) => guest.family_side === 'BRIDE');
    const groomGuests = uploadedGuests.filter((guest) => guest.family_side === 'GROOM');
    expect(brideGuests).toHaveLength(10);
    expect(groomGuests).toHaveLength(5);

    const claire = uploadedGuests.find((guest) => guest.name === 'Claire');
    expect(claire?.is_primary_guest).toBe(true);
    expect(claire?.parking_coupon).toBe(1);
  });

});
