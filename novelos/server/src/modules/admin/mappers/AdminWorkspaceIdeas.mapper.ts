import { BadRequestException } from '@nestjs/common';
import type {
  IdeaPriority,
  IdeaStatus,
  IdeaType,
  WorkspaceIdeaRecord,
} from '@server/root/modules/admin/admin-workspace-ideas.types';

export type AdminWorkspaceIdeaRow = {
  id: number;
  title: string;
  status: string;
  type: string;
  scope: string;
  priority: string;
  origin: string;
  tags: string;
  owner_links: string;
  summary: string;
  story_value: string;
  constraints: string;
  notes: string;
  created_project_ref: string | null;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  is_archived: boolean;
};

const workspaceIdeaIdPattern = /^WIDEA-(\d+)$/iu;

export class AdminWorkspaceIdeasMapper {
  parseId(value: string): number {
    const match = workspaceIdeaIdPattern.exec(value.trim());
    const id = match ? Number(match[1]) : Number.NaN;
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new BadRequestException('INVALID_WORKSPACE_IDEA_ID');
    }
    return id;
  }

  map(row: AdminWorkspaceIdeaRow): WorkspaceIdeaRecord {
    return {
      id: `WIDEA-${String(row.id).padStart(4, '0')}`,
      title: row.title,
      status: row.status as IdeaStatus,
      type: row.type as IdeaType,
      role: 'PROJECT',
      scope: row.scope,
      priority: row.priority as IdeaPriority,
      origin: row.origin,
      tags: row.tags,
      ownerLinks: row.owner_links,
      patternId: '',
      motifFamilies: '',
      storyFunctions: '',
      pressureAxes: '',
      retrievalKeys: '',
      sourceWorks: '',
      useWhen: '',
      avoidWhen: '',
      createdProjectId: row.created_project_ref ?? undefined,
      createdByUserId: row.created_by_user_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      summary: row.summary,
      storyValue: row.story_value,
      constraints: row.constraints,
      notes: row.notes,
      file: '',
      archived: row.is_archived,
    };
  }

  maps(rows: AdminWorkspaceIdeaRow[]): WorkspaceIdeaRecord[] {
    return rows.map((row) => this.map(row));
  }
}

export const adminWorkspaceIdeasMapper = new AdminWorkspaceIdeasMapper();
