import {
  DEFAULT_TRASH_RETENTION_DAYS,
  resolveTrashRetentionDays,
} from '@server/root/modules/story-workflow/story-trash.policy';

describe('story trash policy', () => {
  it('defaults retention to 90 days', () => {
    expect(DEFAULT_TRASH_RETENTION_DAYS).toBe(90);
    expect(resolveTrashRetentionDays(undefined)).toBe(90);
    expect(resolveTrashRetentionDays('invalid')).toBe(90);
  });

  it('accepts a positive TRASH_RETENTION_DAYS override', () => {
    expect(resolveTrashRetentionDays('120')).toBe(120);
  });
});
