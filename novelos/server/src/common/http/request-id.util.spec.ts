import {
  isSafeRequestId,
  normalizeRequestId,
} from '@server/root/common/http/request-id.util';

describe('request id policy', () => {
  it('keeps bounded header-safe request ids', () => {
    expect(isSafeRequestId('request-123')).toBe(true);
    expect(normalizeRequestId(' request-123 ')).toBe('request-123');
  });

  it('replaces empty, oversized, and control-character values', () => {
    for (const value of ['', 'x'.repeat(101), 'request\r\nX-Leak: true']) {
      const generated = normalizeRequestId(value);
      expect(generated).toMatch(/^[0-9a-f-]{36}$/u);
    }
  });
});
