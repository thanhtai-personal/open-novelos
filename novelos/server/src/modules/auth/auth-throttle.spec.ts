import {
  THROTTLER_LIMIT,
  THROTTLER_TTL,
} from '@nestjs/throttler/dist/throttler.constants';
import { AuthController } from '@server/root/modules/auth/auth.controller';

describe('AuthController rate limits', () => {
  const sensitiveMethods = [
    'signUp',
    'signIn',
    'signInStudio',
    'refresh',
    'forgotPassword',
  ] as const;

  it.each(sensitiveMethods)(
    'limits %s to ten attempts per minute',
    (method) => {
      const handler = AuthController.prototype[method];
      expect(Reflect.getMetadata(`${THROTTLER_LIMIT}default`, handler)).toBe(
        10,
      );
      expect(Reflect.getMetadata(`${THROTTLER_TTL}default`, handler)).toBe(
        60_000,
      );
    },
  );
});
