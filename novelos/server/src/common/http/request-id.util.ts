import { randomUUID } from 'node:crypto';

export function isSafeRequestId(value: string): boolean {
  return value.length <= 100 && /^[A-Za-z0-9._:-]+$/u.test(value);
}

export function normalizeRequestId(
  value: string | string[] | undefined,
): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  const normalized = candidate?.trim() ?? '';
  return isSafeRequestId(normalized) ? normalized : randomUUID();
}
