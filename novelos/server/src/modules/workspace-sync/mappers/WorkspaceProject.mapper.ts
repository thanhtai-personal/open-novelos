import type { ProjectRow } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';

export class WorkspaceProjectMapper {
  map(row: ProjectRow) {
    return {
      id: row.id,
      syncId: row.sync_id,
      ownerUserId: row.owner_user_id,
      ownerDisplayName: row.owner_display_name ?? null,
      ownerEmail: row.owner_email ?? null,
      slug: row.slug,
      name: row.name,
      status: row.status,
      knowledgeVersion: row.active_knowledge_version,
      revision: row.sync_revision,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  maps(rows: ProjectRow[]) {
    return rows.map((row) => this.map(row));
  }
}

export const workspaceProjectMapper = new WorkspaceProjectMapper();
