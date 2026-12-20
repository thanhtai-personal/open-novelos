import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';
import type { AuthorMcpPermission } from '@server/root/modules/author-mcp/author-mcp-operation.policy';

type RpcResponse = { data: unknown; error: { message: string } | null };

@Injectable()
export class AuthorMcpSessionPermissionDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async grantApproval(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionId: string;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc(
      'grant_author_mcp_session_approval',
      {
        p_project_id: params.projectId,
        p_user_id: params.userId,
        p_oauth_client_id: params.oauthClientId,
        p_chat_session_hash: hashChatSessionId(params.chatSessionId),
      },
    )) as RpcResponse;
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async revokeApproval(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionId: string;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc(
      'revoke_author_mcp_session_approval',
      {
        p_project_id: params.projectId,
        p_user_id: params.userId,
        p_oauth_client_id: params.oauthClientId,
        p_chat_session_hash: hashChatSessionId(params.chatSessionId),
      },
    )) as RpcResponse;
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async grantAction(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionId: string;
    permission: AuthorMcpPermission;
  }) {
    const { data, error } = (await this.supabase
      .createServiceRoleClient()
      .rpc('grant_author_mcp_session_permission', {
        p_project_id: params.projectId,
        p_user_id: params.userId,
        p_oauth_client_id: params.oauthClientId,
        p_chat_session_hash: hashChatSessionId(params.chatSessionId),
        p_permission: params.permission,
      })) as RpcResponse;
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async revokeAction(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionId: string;
    permission: AuthorMcpPermission;
  }) {
    const { data, error } = (await this.supabase
      .createServiceRoleClient()
      .rpc('revoke_author_mcp_session_permission', {
        p_project_id: params.projectId,
        p_user_id: params.userId,
        p_oauth_client_id: params.oauthClientId,
        p_chat_session_hash: hashChatSessionId(params.chatSessionId),
        p_permission: params.permission,
      })) as RpcResponse;
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async status(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionId: string;
  }) {
    const now = new Date().toISOString();
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('author_mcp_session_permissions')
      .select('permission,expires_at')
      .eq('project_id', params.projectId)
      .eq('user_id', params.userId)
      .eq('oauth_client_id', params.oauthClientId)
      .eq('chat_session_hash', hashChatSessionId(params.chatSessionId))
      .is('revoked_at', null)
      .gt('expires_at', now)
      .in('permission', [
        'review.approve',
        'review.reject',
        'story.soft_delete',
        'story.graph.reconcile',
        'workflow.rule_waiver',
      ]);
    if (error) throw mapStoryDatabaseError(error);
    const rows = (data ?? []) as Array<{
      permission: string;
      expires_at: string;
    }>;
    return {
      permissions: rows.map((row) => ({
        permission: row.permission,
        expiresAt: row.expires_at,
      })),
    };
  }
}

export function hashChatSessionId(chatSessionId: string): string {
  return createHash('sha256').update(chatSessionId).digest('hex');
}
