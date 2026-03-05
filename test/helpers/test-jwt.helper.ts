import { JwtService } from '@nestjs/jwt';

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
