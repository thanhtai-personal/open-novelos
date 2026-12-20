import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import type { EncryptedGithubCredential } from '@server/root/modules/github-sync/github-credential-crypto.util';
import type { GithubSyncDirection } from '@server/root/modules/github-sync/dto/run-github-sync.dto';

export type GithubConnectionRow = {
  user_id: string;
  github_user_id: number;
  github_login: string;
  access_token_ciphertext: string;
  access_token_nonce: string;
  access_token_auth_tag: string;
  refresh_token_ciphertext: string | null;
  refresh_token_nonce: string | null;
  refresh_token_auth_tag: string | null;
  key_version: number;
  access_token_expires_at: string | null;
  refresh_token_expires_at: string | null;
  scopes: string[];
  updated_at: string;
};

export type GithubBindingRow = {
  project_id: string;
  user_id: string;
  repository_id: number;
  repository_owner: string;
  repository_name: string;
  repository_full_name: string;
  branch: string;
  root_path: string;
  can_push: boolean;
  last_synced_commit_sha: string | null;
  last_synced_knowledge_version: number | null;
  last_manifest_json: Record<string, unknown>;
  last_sync_mode: 'DIRECT' | 'PLUGIN' | null;
  last_synced_at: string | null;
  updated_at: string;
};

export type GithubHandoffRow = {
  id: string;
  user_id: string;
  project_id: string;
  direction: GithubSyncDirection;
  expected_head_sha: string | null;
  expected_knowledge_version: number;
  payload_json: Record<string, unknown>;
  expires_at: string;
  consumed_at: string | null;
};

@Injectable()
export class GithubSyncDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async getConnection(userId: string): Promise<GithubConnectionRow | null> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('author_github_connections')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle<GithubConnectionRow>();
    if (error) throw databaseError(error.message);
    return data;
  }

  async saveConnection(input: {
    userId: string;
    githubUserId: number;
    githubLogin: string;
    access: EncryptedGithubCredential;
    refresh: EncryptedGithubCredential | null;
    accessTokenExpiresAt: string | null;
    refreshTokenExpiresAt: string | null;
    scopes: string[];
  }): Promise<void> {
    const { error } = await this.supabase
      .createServiceRoleClient()
      .from('author_github_connections')
      .upsert(
        {
          user_id: input.userId,
          github_user_id: input.githubUserId,
          github_login: input.githubLogin,
          access_token_ciphertext: input.access.ciphertext,
          access_token_nonce: input.access.nonce,
          access_token_auth_tag: input.access.authTag,
          refresh_token_ciphertext: input.refresh?.ciphertext ?? null,
          refresh_token_nonce: input.refresh?.nonce ?? null,
          refresh_token_auth_tag: input.refresh?.authTag ?? null,
          key_version: input.access.keyVersion,
          access_token_expires_at: input.accessTokenExpiresAt,
          refresh_token_expires_at: input.refreshTokenExpiresAt,
          scopes: input.scopes,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
    if (error) {
      if (
        error.code === '23505' &&
        error.message.includes('idx_author_github_connections_identity')
      ) {
        throw new ConflictException({
          code: 'GITHUB_ACCOUNT_ALREADY_CONNECTED',
          message:
            'Tài khoản GitHub này đã được liên kết với một tài khoản NovelOS khác. Hãy ngắt kết nối GitHub ở tài khoản NovelOS đó, sau đó bắt đầu kết nối lại.',
        });
      }
      throw databaseError(error.message);
    }
  }

  async deleteConnection(userId: string): Promise<void> {
    const { error } = await this.supabase
      .createServiceRoleClient()
      .from('author_github_connections')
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
      .from('author_github_oauth_states')
      .delete()
      .eq('user_id', input.userId);
    if (cleanupError) throw databaseError(cleanupError.message);
    const { error } = await client.from('author_github_oauth_states').insert({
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
    const client = this.supabase.createServiceRoleClient();
    const now = new Date().toISOString();
    const { data, error } = await client
      .from('author_github_oauth_states')
      .delete()
      .eq('state_hash', stateHash)
      .gt('expires_at', now)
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
  ): Promise<GithubBindingRow | null> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('github_project_bindings')
      .select('*')
      .eq('user_id', userId)
      .eq('project_id', projectId)
      .maybeSingle<GithubBindingRow>();
    if (error) throw databaseError(error.message);
    return data;
  }

  async saveBinding(input: {
    userId: string;
    projectId: string;
    repositoryId: number;
    owner: string;
    name: string;
    branch: string;
    rootPath: string;
    canPush: boolean;
    resetBase: boolean;
  }): Promise<GithubBindingRow> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('github_project_bindings')
      .upsert(
        {
          project_id: input.projectId,
          user_id: input.userId,
          repository_id: input.repositoryId,
          repository_owner: input.owner,
          repository_name: input.name,
          branch: input.branch,
          root_path: input.rootPath,
          can_push: input.canPush,
          ...(input.resetBase
            ? {
                last_synced_commit_sha: null,
                last_synced_knowledge_version: null,
                last_manifest_json: {},
                last_sync_mode: null,
                last_synced_at: null,
              }
            : {}),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'project_id' },
      )
      .select('*')
      .single<GithubBindingRow>();
    if (error) throw databaseError(error.message);
    return data;
  }

  async updateSyncBase(input: {
    userId: string;
    projectId: string;
    repositoryId: number;
    branch: string;
    rootPath: string;
    commitSha: string;
    knowledgeVersion: number;
    manifest: Record<string, unknown>;
    mode: 'DIRECT' | 'PLUGIN';
  }): Promise<void> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('github_project_bindings')
      .update({
        last_synced_commit_sha: input.commitSha,
        last_synced_knowledge_version: input.knowledgeVersion,
        last_manifest_json: input.manifest,
        last_sync_mode: input.mode,
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('project_id', input.projectId)
      .eq('user_id', input.userId)
      .eq('repository_id', input.repositoryId)
      .eq('branch', input.branch)
      .eq('root_path', input.rootPath)
      .select('project_id')
      .maybeSingle<{ project_id: string }>();
    if (error) throw databaseError(error.message);
    if (!data) throw new ConflictException('GITHUB_PROJECT_BINDING_CHANGED');
  }

  async assertBindingCurrent(input: {
    userId: string;
    projectId: string;
    repositoryId: number;
    branch: string;
    rootPath: string;
  }): Promise<void> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('github_project_bindings')
      .select('project_id')
      .eq('project_id', input.projectId)
      .eq('user_id', input.userId)
      .eq('repository_id', input.repositoryId)
      .eq('branch', input.branch)
      .eq('root_path', input.rootPath)
      .maybeSingle<{ project_id: string }>();
    if (error) throw databaseError(error.message);
    if (!data) throw new ConflictException('GITHUB_PROJECT_BINDING_CHANGED');
  }

  async createHandoff(input: {
    userId: string;
    projectId: string;
    direction: GithubSyncDirection;
    expectedHeadSha: string | null;
    expectedKnowledgeVersion: number;
    payload: Record<string, unknown>;
    expiresAt: string;
  }): Promise<{ id: string; expiresAt: string }> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('github_sync_handoffs')
      .insert({
        user_id: input.userId,
        project_id: input.projectId,
        direction: input.direction,
        expected_head_sha: input.expectedHeadSha,
        expected_knowledge_version: input.expectedKnowledgeVersion,
        payload_json: input.payload,
        expires_at: input.expiresAt,
      })
      .select('id,expires_at')
      .single<{ id: string; expires_at: string }>();
    if (error) throw databaseError(error.message);
    return { id: data.id, expiresAt: data.expires_at };
  }

  async claimHandoff(
    userId: string,
    projectId: string,
    handoffId: string,
  ): Promise<GithubHandoffRow | null> {
    const consumedAt = new Date().toISOString();
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('github_sync_handoffs')
      .update({ consumed_at: consumedAt })
      .eq('id', handoffId)
      .eq('user_id', userId)
      .eq('project_id', projectId)
      .is('consumed_at', null)
      .gt('expires_at', consumedAt)
      .select('*')
      .maybeSingle<GithubHandoffRow>();
    if (error) throw databaseError(error.message);
    return data;
  }
}

function databaseError(message: string): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: 'GITHUB_SYNC_STORAGE_UNAVAILABLE',
    message,
  });
}
