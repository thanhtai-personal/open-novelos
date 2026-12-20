import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';
import type { ResourceFeedbackDto } from '@server/root/modules/story-workflow/dto/resource-feedback.dto';

type ReviewRow = {
  id: string;
  project_id: string;
  target_type: string;
  target_id: string;
  target_version_id: string | null;
  review_type: string;
  status: string;
  priority: string;
  title: string;
  summary: string | null;
  created_by_type: string;
  created_by_id: string;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  proposal_json?: Record<string, unknown>;
  base_target_revision?: number | null;
};

type RpcResult = {
  data: unknown;
  error: { message: string } | null;
};

export type ActiveTargetPointer = {
  versionId: string | null;
  ownerRevision: number;
  activeVersionId?: string | null;
  syncRevision?: number;
  approvedVersionId?: string | null;
  approvedRevision?: number;
  rawVersionId?: string | null;
  softDeleted?: boolean;
};

@Injectable()
export class StoryReviewsDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async rebuildOutlineGraph(projectId: string, actorId: string) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('rebuild_story_graph_from_cloud', {
        p_project_id: projectId,
        p_actor_id: actorId,
      });
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async list(projectId: string, status?: string) {
    const client = this.supabase.createServiceRoleClient();
    const pageSize = 200;
    const rows: ReviewRow[] = [];
    for (let offset = 0; ; offset += pageSize) {
      let query = client
        .from('review_items')
        .select(
          'id,project_id,target_type,target_id,target_version_id,review_type,status,priority,title,summary,created_by_type,created_by_id,created_at,reviewed_by,reviewed_at,review_note,proposal_json,base_target_revision',
        )
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (status === 'PENDING_REVIEW_OR_STALE') {
        query = query.in('status', ['PENDING_REVIEW', 'STALE']);
      } else if (status === 'OUTLINE_LIFECYCLE') {
        query = query
          .eq('review_type', 'OUTLINE_PROPOSAL')
          .in('status', [
            'APPROVED',
            'PENDING_REVIEW',
            'STALE',
            'REJECTED',
            'SUPERSEDED',
          ]);
      } else if (status) {
        query = query.eq('status', status);
      }
      const { data, error } = await query;
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as ReviewRow[];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  }

  async get(projectId: string, reviewId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('review_items')
      .select(
        'id,project_id,target_type,target_id,target_version_id,review_type,status,priority,title,summary,created_by_type,created_by_id,created_at,reviewed_by,reviewed_at,review_note,proposal_json,base_target_revision',
      )
      .eq('project_id', projectId)
      .eq('id', reviewId)
      .maybeSingle<ReviewRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async getActivePointers(
    targetType: 'DOCUMENT' | 'ENTITY',
    targetIds: string[],
  ): Promise<Map<string, ActiveTargetPointer>> {
    if (!targetIds.length) return new Map();
    const client = this.supabase.createServiceRoleClient();
    if (targetType === 'DOCUMENT') {
      const { data, error } = await client
        .from('story_documents')
        .select(
          'id,document_type,current_active_version_id,current_approved_version_id,current_raw_version_id,sync_revision,approved_revision,sync_deleted_at',
        )
        .in('id', targetIds);
      if (error) throw mapStoryDatabaseError(error);
      return new Map(
        (
          (data ?? []) as Array<{
            id: string;
            document_type: string;
            current_active_version_id: string | null;
            current_approved_version_id: string | null;
            current_raw_version_id: string | null;
            sync_revision: number;
            approved_revision: number;
            sync_deleted_at: string | null;
          }>
        ).map((row) => [
          row.id,
          {
            versionId:
              row.document_type === 'CHAPTER'
                ? (row.current_approved_version_id ??
                  row.current_active_version_id)
                : row.current_active_version_id,
            ownerRevision:
              row.document_type === 'CHAPTER'
                ? row.approved_revision
                : row.sync_revision,
            softDeleted: row.sync_deleted_at != null,
            ...(row.document_type === 'CHAPTER'
              ? {
                  activeVersionId: row.current_active_version_id,
                  syncRevision: row.sync_revision,
                  approvedVersionId: row.current_approved_version_id,
                  approvedRevision: row.approved_revision,
                  rawVersionId: row.current_raw_version_id,
                }
              : {}),
          },
        ]),
      );
    }
    const { data, error } = await client
      .from('story_entities')
      .select('id,active_version_id,sync_revision')
      .in('id', targetIds);
    if (error) throw mapStoryDatabaseError(error);
    return new Map(
      (
        (data ?? []) as Array<{
          id: string;
          active_version_id: string | null;
          sync_revision: number;
        }>
      ).map((row) => [
        row.id,
        {
          versionId: row.active_version_id,
          ownerRevision: row.sync_revision,
        },
      ]),
    );
  }


  async approve(params: {
    projectId: string;
    reviewId: string;
    reviewerId: string;
    expectedBaseVersionId?: string | null;
    reviewNote?: string | null;
    resourceFeedback?: ResourceFeedbackDto[];
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('submit_story_review_decision', {
      p_project_id: params.projectId,
      p_review_id: params.reviewId,
      p_reviewer_id: params.reviewerId,
      p_decision: 'APPROVED',
      p_expected_base_version_id: params.expectedBaseVersionId ?? null,
      p_reason_code: null,
      p_reason_text: null,
      p_review_note: params.reviewNote ?? null,
      p_resource_feedback: params.resourceFeedback ?? [],
    })) as RpcResult;
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async approveWithMcpSession(params: {
    projectId: string;
    reviewId: string;
    reviewerId: string;
    oauthClientId: string;
    chatSessionHash: string;
    expectedBaseVersionId: string | null;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc(
      'approve_story_review_with_mcp_session',
      {
        p_project_id: params.projectId,
        p_review_id: params.reviewId,
        p_reviewer_id: params.reviewerId,
        p_oauth_client_id: params.oauthClientId,
        p_chat_session_hash: params.chatSessionHash,
        p_expected_base_version_id: params.expectedBaseVersionId,
      },
    )) as RpcResult;
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async reject(params: {
    projectId: string;
    reviewId: string;
    reviewerId: string;
    reasonCode: string;
    reasonText?: string | null;
    reviewNote?: string | null;
    resourceFeedback?: ResourceFeedbackDto[];
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('submit_story_review_decision', {
      p_project_id: params.projectId,
      p_review_id: params.reviewId,
      p_reviewer_id: params.reviewerId,
      p_decision: 'REJECTED',
      p_expected_base_version_id: null,
      p_reason_code: params.reasonCode,
      p_reason_text: params.reasonText ?? null,
      p_review_note: params.reviewNote ?? null,
      p_resource_feedback: params.resourceFeedback ?? [],
    })) as RpcResult;
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async rejectWithMcpSession(params: {
    projectId: string;
    reviewId: string;
    reviewerId: string;
    oauthClientId: string;
    chatSessionHash: string;
    reasonCode: string;
    reasonText?: string | null;
    reviewNote?: string | null;
  }) {
    const { data, error } = (await this.supabase
      .createServiceRoleClient()
      .rpc('reject_story_review_with_mcp_session', {
        p_project_id: params.projectId,
        p_review_id: params.reviewId,
        p_reviewer_id: params.reviewerId,
        p_oauth_client_id: params.oauthClientId,
        p_chat_session_hash: params.chatSessionHash,
        p_reason_code: params.reasonCode,
        p_reason_text: params.reasonText ?? null,
        p_review_note: params.reviewNote ?? null,
      })) as RpcResult;
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async edit(params: {
    projectId: string;
    reviewId: string;
    authorId: string;
    contentMd?: string | null;
    contentJson?: Record<string, unknown> | null;
    changeSummary?: string | null;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('create_author_review_revision', {
      p_project_id: params.projectId,
      p_review_id: params.reviewId,
      p_author_id: params.authorId,
      p_content_md: params.contentMd ?? null,
      p_content_json: params.contentJson ?? null,
      p_change_summary: params.changeSummary ?? null,
    })) as RpcResult;
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async getDocumentVersion(versionId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_document_versions')
      .select('*')
      .eq('id', versionId)
      .maybeSingle<Record<string, unknown>>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async getEntityVersion(versionId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_entity_versions')
      .select('*')
      .eq('id', versionId)
      .maybeSingle<Record<string, unknown>>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }
}
