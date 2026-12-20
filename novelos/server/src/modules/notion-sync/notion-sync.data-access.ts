import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import type { EncryptedNotionCredential } from '@server/root/modules/notion-sync/notion-credential-crypto.util';

export type NotionConnectionRow = {
  user_id: string;
  notion_workspace_id: string;
  notion_workspace_name: string | null;
  notion_workspace_icon: string | null;
  notion_owner_json: Record<string, unknown>;
  access_token_ciphertext: string;
  access_token_nonce: string;
  access_token_auth_tag: string;
  refresh_token_ciphertext: string | null;
  refresh_token_nonce: string | null;
  refresh_token_auth_tag: string | null;
  key_version: number;
  access_token_expires_at: string | null;
  updated_at: string;
};

export type NotionBindingRow = {
  project_id: string;
  user_id: string;
  page_id: string;
  page_title: string;
  page_url: string | null;
  last_synced_knowledge_version: number | null;
  last_manifest_json: Record<string, unknown>;
  last_synced_at: string | null;
  updated_at: string;
};

@Injectable()
export class NotionSyncDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async getConnection(userId: string): Promise<NotionConnectionRow | null> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('author_notion_connections')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle<NotionConnectionRow>();
    if (error) throw databaseError(error.message);
    return data;
  }

  async saveConnection(input: {
    userId: string;
    workspaceId: string;
    workspaceName: string | null;
    workspaceIcon: string | null;
    owner: Record<string, unknown>;
    access: EncryptedNotionCredential;
    refresh: EncryptedNotionCredential | null;
    accessTokenExpiresAt: string | null;
  }): Promise<void> {
    const { error } = await this.supabase
      .createServiceRoleClient()
      .from('author_notion_connections')
      .upsert(
        {
          user_id: input.userId,
          notion_workspace_id: input.workspaceId,
          notion_workspace_name: input.workspaceName,
          notion_workspace_icon: input.workspaceIcon,
          notion_owner_json: input.owner,
          access_token_ciphertext: input.access.ciphertext,
          access_token_nonce: input.access.nonce,
          access_token_auth_tag: input.access.authTag,
          refresh_token_ciphertext: input.refresh?.ciphertext ?? null,
          refresh_token_nonce: input.refresh?.nonce ?? null,
          refresh_token_auth_tag: input.refresh?.authTag ?? null,
          key_version: input.access.keyVersion,
          access_token_expires_at: input.accessTokenExpiresAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
    if (error) throw databaseError(error.message);
  }

  async deleteConnection(userId: string): Promise<void> {
    const { error } = await this.supabase
      .createServiceRoleClient()
      .from('author_notion_connections')
      .delete()
      .eq('user_id', userId);
    if (error) throw databaseError(error.message);
  }

  async createOAuthState(input: {
    stateHash: string;
    userId: string;
    redirectPath: string;
    expiresAt: string;
  }): Promise<void> {
    const client = this.supabase.createServiceRoleClient();
    const { error: cleanupError } = await client
      .from('author_notion_oauth_states')
      .delete()
      .eq('user_id', input.userId);
    if (cleanupError) throw databaseError(cleanupError.message);
    const { error } = await client.from('author_notion_oauth_states').insert({
      state_hash: input.stateHash,
      user_id: input.userId,
      redirect_path: input.redirectPath,
      expires_at: input.expiresAt,
    });
    if (error) throw databaseError(error.message);
  }

  async consumeOAuthState(stateHash: string): Promise<{
    userId: string;
    redirectPath: string;
  } | null> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('author_notion_oauth_states')
      .delete()
      .eq('state_hash', stateHash)
      .gt('expires_at', new Date().toISOString())
      .select('user_id,redirect_path')
      .maybeSingle<{ user_id: string; redirect_path: string }>();
    if (error) throw databaseError(error.message);
    return data
      ? { userId: data.user_id, redirectPath: data.redirect_path }
      : null;
  }

  async getBinding(
    userId: string,
    projectId: string,
  ): Promise<NotionBindingRow | null> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('notion_project_bindings')
      .select('*')
      .eq('user_id', userId)
      .eq('project_id', projectId)
      .maybeSingle<NotionBindingRow>();
    if (error) throw databaseError(error.message);
    return data;
  }

  async saveBinding(input: {
    userId: string;
    projectId: string;
    pageId: string;
    pageTitle: string;
    pageUrl: string | null;
    resetBase: boolean;
  }): Promise<NotionBindingRow> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('notion_project_bindings')
      .upsert(
        {
          user_id: input.userId,
          project_id: input.projectId,
          page_id: input.pageId,
          page_title: input.pageTitle,
          page_url: input.pageUrl,
          ...(input.resetBase
            ? {
                last_synced_knowledge_version: null,
                last_manifest_json: {},
                last_synced_at: null,
              }
            : {}),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'project_id' },
      )
      .select('*')
      .single<NotionBindingRow>();
    if (error) throw databaseError(error.message);
    return data;
  }

  async updateSyncBase(input: {
    userId: string;
    projectId: string;
    pageId: string;
    knowledgeVersion: number;
    manifest: Record<string, unknown>;
  }): Promise<void> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('notion_project_bindings')
      .update({
        last_synced_knowledge_version: input.knowledgeVersion,
        last_manifest_json: input.manifest,
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', input.userId)
      .eq('project_id', input.projectId)
      .eq('page_id', input.pageId)
      .select('project_id')
      .maybeSingle<{ project_id: string }>();
    if (error) throw databaseError(error.message);
    if (!data) throw new ConflictException('NOTION_PROJECT_BINDING_CHANGED');
  }

  async assertBindingCurrent(input: {
    userId: string;
    projectId: string;
    pageId: string;
  }): Promise<void> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('notion_project_bindings')
      .select('project_id')
      .eq('user_id', input.userId)
      .eq('project_id', input.projectId)
      .eq('page_id', input.pageId)
      .maybeSingle<{ project_id: string }>();
    if (error) throw databaseError(error.message);
    if (!data) throw new ConflictException('NOTION_PROJECT_BINDING_CHANGED');
  }

  async acquireSyncLock(input: {
    userId: string;
    projectId: string;
    pageId: string;
    lockToken: string;
    lockedUntil: string;
  }): Promise<boolean> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('claim_notion_project_sync_lock', {
        p_user_id: input.userId,
        p_project_id: input.projectId,
        p_page_id: input.pageId,
        p_lock_token: input.lockToken,
        p_locked_until: input.lockedUntil,
      });
    if (error) throw databaseError(error.message);
    return data === true;
  }

  async releaseSyncLock(
    userId: string,
    projectId: string,
    lockToken: string,
  ): Promise<void> {
    const { error } = await this.supabase
      .createServiceRoleClient()
      .rpc('release_notion_project_sync_lock', {
        p_user_id: userId,
        p_project_id: projectId,
        p_lock_token: lockToken,
      });
    if (error) throw databaseError(error.message);
  }
}

function databaseError(message: string): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: 'NOTION_SYNC_STORAGE_UNAVAILABLE',
    message,
  });
}
