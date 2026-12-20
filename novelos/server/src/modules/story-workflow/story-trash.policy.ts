export const DEFAULT_TRASH_RETENTION_DAYS = 90;

export function resolveTrashRetentionDays(
  value = process.env.TRASH_RETENTION_DAYS,
) {
  if (!value) return DEFAULT_TRASH_RETENTION_DAYS;
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_TRASH_RETENTION_DAYS;
}
