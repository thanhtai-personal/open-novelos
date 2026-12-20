import { mapAdminAuditLog } from '@server/root/modules/admin/admin-audit-log';

describe('mapAdminAuditLog', () => {
  it('maps database audit rows to the admin API shape', () => {
    expect(
      mapAdminAuditLog({
        action: 'chapter.publish',
        actor_id: 'admin-1',
        created_at: '2026-07-14T08:00:00.000Z',
        entity_id: 'chapter-1',
        entity_type: 'chapter',
        id: 'audit-1',
        metadata: { status: 'published' },
      }),
    ).toEqual({
      action: 'chapter.publish',
      actorId: 'admin-1',
      createdAt: '2026-07-14T08:00:00.000Z',
      entityId: 'chapter-1',
      entityType: 'chapter',
      id: 'audit-1',
      metadata: { status: 'published' },
    });
  });

  it('returns an empty metadata object when a row has null metadata', () => {
    expect(
      mapAdminAuditLog({
        action: 'payment.confirm',
        actor_id: null,
        created_at: '2026-07-14T08:00:00.000Z',
        entity_id: null,
        entity_type: 'payment',
        id: 'audit-2',
        metadata: null,
      }).metadata,
    ).toEqual({});
  });
});
