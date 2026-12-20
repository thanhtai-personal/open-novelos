import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import type { StoryTrashTargetType } from '@server/root/modules/story-workflow/dto/soft-delete-story-record.dto';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

const TABLE_BY_TYPE: Record<StoryTrashTargetType, string> = {
  DOCUMENT: 'story_documents',
  ENTITY: 'story_entities',
  IDEA: 'story_ideas',
  MOTIF: 'story_motifs',
  SKILL: 'story_skills',
};

export type StoryTrashEntry = {
  id: string;
  targetType: StoryTrashTargetType;
  deletedAt: string;
};

@Injectable()
export class StoryTrashDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async softDelete(
    projectId: string,
    targetType: StoryTrashTargetType,
    targetId: string,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const deletedAt = new Date().toISOString();
    const { data, error } = await client
      .from(TABLE_BY_TYPE[targetType])
      .update({ sync_deleted_at: deletedAt })
      .eq('project_id', projectId)
      .eq('id', targetId)
      .is('sync_deleted_at', null)
      .select('id,sync_deleted_at')
      .maybeSingle<{ id: string; sync_deleted_at: string }>();
    if (error) throw mapStoryDatabaseError(error);
    return data ? { id: data.id, deletedAt: data.sync_deleted_at } : null;
  }

  async softDeleteWithMcpSession(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionHash: string;
    targetType: StoryTrashTargetType;
    targetId: string;
    reason: string;
  }) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('soft_delete_story_record_with_mcp_session', {
        p_project_id: params.projectId,
        p_user_id: params.userId,
        p_oauth_client_id: params.oauthClientId,
        p_chat_session_hash: params.chatSessionHash,
        p_target_type: params.targetType,
        p_target_id: params.targetId,
        p_reason: params.reason,
      });
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async restore(
    projectId: string,
    targetType: StoryTrashTargetType,
    targetId: string,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from(TABLE_BY_TYPE[targetType])
      .update({ sync_deleted_at: null })
      .eq('project_id', projectId)
      .eq('id', targetId)
      .not('sync_deleted_at', 'is', null)
      .select('id')
      .maybeSingle<{ id: string }>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async list(projectId: string): Promise<StoryTrashEntry[]> {
    const client = this.supabase.createServiceRoleClient();
    const groups = await Promise.all(
      (Object.entries(TABLE_BY_TYPE) as [StoryTrashTargetType, string][]).map(
        async ([targetType, table]) => {
          const { data, error } = await client
            .from(table)
            .select('id,sync_deleted_at')
            .eq('project_id', projectId)
            .not('sync_deleted_at', 'is', null)
            .order('sync_deleted_at', { ascending: true });
          if (error) throw mapStoryDatabaseError(error);
          return (data ?? []).flatMap((row) => {
            const record = row as { id?: unknown; sync_deleted_at?: unknown };
            return typeof record.id === 'string' &&
              typeof record.sync_deleted_at === 'string'
              ? [
                  {
                    id: record.id,
                    targetType,
                    deletedAt: record.sync_deleted_at,
                  },
                ]
              : [];
          });
        },
      ),
    );
    return groups
      .flat()
      .sort((left, right) => left.deletedAt.localeCompare(right.deletedAt));
  }

  async purge(projectId: string, entries: StoryTrashEntry[]) {
    const client = this.supabase.createServiceRoleClient();
    let purged = 0;
    for (const [targetType, table] of Object.entries(TABLE_BY_TYPE) as [
      StoryTrashTargetType,
      string,
    ][]) {
      const ids = entries
        .filter((entry) => entry.targetType === targetType)
        .map((entry) => entry.id);
      if (!ids.length) continue;
      const { data, error } = await client
        .from(table)
        .delete()
        .eq('project_id', projectId)
        .in('id', ids)
        .not('sync_deleted_at', 'is', null)
        .select('id');
      if (error) throw mapStoryDatabaseError(error);
      purged += data?.length ?? 0;
    }
    return purged;
  }
}
