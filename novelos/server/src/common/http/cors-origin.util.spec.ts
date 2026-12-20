import { isCorsOriginAllowed } from '@server/root/common/http/cors-origin.util';

describe('isCorsOriginAllowed', () => {
  it('fails closed for an empty production allowlist', () => {
    expect(
      isCorsOriginAllowed({
        allowedOrigins: new Set(),
        isProduction: true,
        origin: 'https://attacker.example',
      }),
    ).toBe(false);
  });

  it('keeps the empty allowlist development convenience', () => {
    expect(
      isCorsOriginAllowed({
        allowedOrigins: new Set(),
        isProduction: false,
        origin: 'http://localhost:5173',
      }),
    ).toBe(true);
  });

  it('allows server-to-server requests without an Origin header', () => {
    expect(
      isCorsOriginAllowed({
        allowedOrigins: new Set(['https://example.com']),
        isProduction: true,
        origin: undefined,
      }),
    ).toBe(true);
  });
});
