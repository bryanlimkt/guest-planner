import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { createTestJwt } from './helpers/test-jwt.helper';

describe('AppController (e2e)', () => {
  let app: INestApplication;
  let authToken: string;
  const TEST_JWT_SECRET = 'test-jwt-secret';

  beforeEach(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    authToken = createTestJwt('tenant-1');
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect('Hello World!');
  });
});
