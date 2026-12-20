export type AdminAuditLogRow = {
  action: string;
  actor_id: string | null;
  created_at: string;
  entity_id: string | null;
  entity_type: string;
  id: string;
  metadata: unknown;
};

export type AdminAuditLog = {
  action: string;
  actorId: string | null;
  createdAt: string;
  entityId: string | null;
  entityType: string;
  id: string;
  metadata: unknown;
};

export function mapAdminAuditLog(row: AdminAuditLogRow): AdminAuditLog {
  return {
    action: row.action,
    actorId: row.actor_id,
    createdAt: row.created_at,
    entityId: row.entity_id,
    entityType: row.entity_type,
    id: row.id,
    metadata: row.metadata ?? {},
  };
}
