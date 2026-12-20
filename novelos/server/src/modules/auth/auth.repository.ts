import { Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { PostgresService } from '@server/root/common/postgres/postgres.service';
import {
  buildWorkspaceIdeaCanon,
  WORKSPACE_IDEA_CANON_SLUG,
  WORKSPACE_IDEA_CANON_SOURCE_PATH,
} from '@server/root/modules/auth/workspace-idea-canon';

export interface AuthAdminGptApiKeyRow extends QueryResultRow {
  id: string;
  user_id: string;
  label: string | null;
  token_prefix: string;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

export interface AuthAppUserRow extends QueryResultRow {
  id: string;
  email: string | null;
  username: string | null;
  is_test_account: boolean;
  role: 'reader' | 'editor' | 'admin' | null;
  status: 'active' | 'locked' | 'disabled' | null;
  display_name: string | null;
  avatar_url: string | null;
  registration_site: string | null;
  vietnamese_author_conversation_enabled: boolean | null;
}

export interface AuthUserAdminListRow extends AuthAppUserRow {
  role: 'reader' | 'editor' | 'admin';
  status: 'active' | 'locked' | 'disabled';
  registration_site: string;
  status_reason: string | null;
  email_verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthWorkspaceAuthorRow extends QueryResultRow {
  id: string;
  email: string | null;
  display_name: string | null;
  role: 'editor' | 'admin';
}

export interface AuthUserProfileSummaryRow extends QueryResultRow {
  id: string;
  display_name: string | null;
  email: string | null;
}

export interface AuthUserCreatedAtRow extends QueryResultRow {
  id: string;
  created_at: string;
}

export interface AuthAuditLogRow extends QueryResultRow {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  project_id: string | null;
  actor_type: string | null;
  actor_external_id: string | null;
  story_target_type: string | null;
  story_target_id: string | null;
  payload_json: Record<string, unknown> | null;
}

export interface AuthAuditLogNoteRow extends QueryResultRow {
  action: string;
  actor_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface AuthStoryGptReceiptRow extends QueryResultRow {
  action: string;
  story_target_type: string | null;
  story_target_id: string | null;
  payload_json: Record<string, unknown> | null;
  created_at: string;
}

export interface AuthAiProjectCredentialRow extends QueryResultRow {
  project_id: string;
  provider: 'openai' | 'anthropic';
  ciphertext: string;
  nonce: string;
  auth_tag: string;
  key_version: number;
  updated_by_user_id: string | null;
  updated_at: string;
}

export interface AuthProjectRow extends QueryResultRow {
  id: string;
  sync_id: string;
  owner_user_id: string | null;
  slug: string;
  name: string;
  status: string;
  active_knowledge_version: number;
  sync_revision: number;
  created_at: string;
  updated_at: string;
  owner_display_name?: string | null;
  owner_email?: string | null;
}

export interface AuthProjectLookupInput {
  projectRef: string;
  ownerUserId?: string;
  ownerlessSlugOnly?: boolean;
  includeSyncId?: boolean;
}

export interface AuthWorkspaceIdeaRow extends QueryResultRow {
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
}

export type AuthWorkspaceIdeaValues = Partial<{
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
  is_archived: boolean;
}>;

const WORKSPACE_IDEA_COLUMNS = [
  'title',
  'status',
  'type',
  'scope',
  'priority',
  'origin',
  'tags',
  'owner_links',
  'summary',
  'story_value',
  'constraints',
  'notes',
  'created_project_ref',
  'is_archived',
] as const;

const WORKSPACE_IDEA_SELECT =
  'id::float8 as id, title, status, type, scope, priority, origin, tags, owner_links, summary, ' +
  'story_value, constraints, notes, created_project_ref, created_by_user_id, ' +
  `to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as created_at, ` +
  `to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at, is_archived`;

export interface AuthWorkspaceOwnerTransferRow extends QueryResultRow {
  id: string;
  project_id: string;
  current_owner_user_id: string;
  requested_owner_user_id: string;
  requested_by_user_id: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  project_name?: string;
  project_slug?: string;
  requested_owner_display_name?: string | null;
  requested_owner_email?: string | null;
}

export interface AuthLandingSettingsRow extends QueryResultRow {
  setting_key: string;
  landing_music_url: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface AuthLoginEventRow extends QueryResultRow {
  id: string;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface AuthorAccessRequestRow extends QueryResultRow {
  id: string;
  user_id: string;
  requested_role: 'editor';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requested_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
}

export interface TestAccountLookup {
  id: string;
  email: string | null;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly postgres: PostgresService) {}

  async authenticateAdminGptApiKey(
    tokenHash: string,
    now: string,
  ): Promise<{ id: string; user_id: string } | null> {
    if (!/^[a-f0-9]{64}$/.test(tokenHash)) {
      throw new Error('Invalid admin GPT API key hash');
    }
    const result = await this.postgres.query<
      QueryResultRow & { id: string; user_id: string }
    >(
      `update public.admin_gpt_api_keys as api_key
       set last_used_at = $2
       where api_key.token_hash = $1
         and api_key.revoked_at is null
         and api_key.expires_at > $2
         and exists (
           select 1 from public.app_users as owner
           where owner.id = api_key.user_id
             and owner.role = 'admin'
             and owner.status = 'active'
         )
       returning api_key.id, api_key.user_id`,
      [tokenHash, now],
    );
    return result.rows[0] ?? null;
  }

  async listAdminGptApiKeys(userId: string): Promise<AuthAdminGptApiKeyRow[]> {
    const result = await this.postgres.query<AuthAdminGptApiKeyRow>(
      `select id, user_id, label, token_prefix, expires_at,
              revoked_at, last_used_at, created_at
       from public.admin_gpt_api_keys
       where user_id = $1
       order by created_at desc`,
      [userId],
    );
    return result.rows;
  }

  async createAdminGptApiKey(input: {
    userId: string;
    label: string | null;
    tokenHash: string;
    tokenPrefix: string;
    expiresAt: string;
  }): Promise<AuthAdminGptApiKeyRow> {
    if (!/^[a-f0-9]{64}$/.test(input.tokenHash)) {
      throw new Error('Invalid admin GPT API key hash');
    }
    const result = await this.postgres.query<AuthAdminGptApiKeyRow>(
      `insert into public.admin_gpt_api_keys
         (user_id, label, token_hash, token_prefix, expires_at)
       values ($1, $2, $3, $4, $5)
       returning id, user_id, label, token_prefix, expires_at,
                 revoked_at, last_used_at, created_at`,
      [
        input.userId,
        input.label,
        input.tokenHash,
        input.tokenPrefix,
        input.expiresAt,
      ],
    );
    const row = result.rows[0];
    if (!row) throw new Error('ADMIN_GPT_API_KEY_CREATE_FAILED');
    return row;
  }

  async revokeAdminGptApiKey(
    userId: string,
    id: string,
    revokedAt: string,
  ): Promise<AuthAdminGptApiKeyRow | null> {
    const result = await this.postgres.query<AuthAdminGptApiKeyRow>(
      `update public.admin_gpt_api_keys
       set revoked_at = $3
       where id = $1 and user_id = $2 and revoked_at is null
       returning id, user_id, label, token_prefix, expires_at,
                 revoked_at, last_used_at, created_at`,
      [id, userId, revokedAt],
    );
    return result.rows[0] ?? null;
  }

  async getLandingSettings(): Promise<AuthLandingSettingsRow | null> {
    const result = await this.postgres.query<AuthLandingSettingsRow>(
      `select setting_key, landing_music_url, updated_by, updated_at
       from public.site_settings
       where setting_key = 'landing'
       limit 1`,
    );
    return result.rows[0] ?? null;
  }

  async updateLandingSettings(
    actorId: string,
    musicUrl: string | null,
  ): Promise<AuthLandingSettingsRow> {
    return this.postgres.transaction(async (client) => {
      const result = await client.query<AuthLandingSettingsRow>(
        `insert into public.site_settings
          (setting_key, landing_music_url, updated_by, updated_at)
         values ('landing', $1, $2, now())
         on conflict (setting_key) do update
         set landing_music_url = excluded.landing_music_url,
             updated_by = excluded.updated_by,
             updated_at = now()
         returning setting_key, landing_music_url, updated_by, updated_at`,
        [musicUrl, actorId],
      );
      const row = result.rows[0];
      if (!row) throw new Error('LANDING_SETTINGS_WRITE_FAILED');
      await client.query(
        `insert into public.audit_logs
          (actor_id, action, entity_type, entity_id, metadata)
         values ($1, 'admin.site_settings.landing_music.update',
                 'site_settings', null, $2::jsonb)`,
        [actorId, JSON.stringify({ musicUrlConfigured: Boolean(musicUrl) })],
      );
      return row;
    });
  }

  async countUsersCreatedBetween(from: Date, to: Date): Promise<number> {
    const result = await this.postgres.query<
      QueryResultRow & { count: string | number }
    >(
      `select count(*)::int as count
       from public.app_users
       where created_at >= $1 and created_at <= $2`,
      [from.toISOString(), to.toISOString()],
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async listUserCreatedAt(): Promise<AuthUserCreatedAtRow[]> {
    const result = await this.postgres.query<AuthUserCreatedAtRow>(
      'select id, created_at from public.app_users',
    );
    return result.rows;
  }

  async listAdminUsers(
    page: number,
    pageSize: number,
  ): Promise<{ rows: AuthUserAdminListRow[]; total: number }> {
    if (!Number.isInteger(page) || page < 1 || page > 100_000) {
      throw new Error('Invalid user-list page');
    }
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 200) {
      throw new Error('Invalid user-list page size');
    }
    const [count, result] = await Promise.all([
      this.postgres.query<QueryResultRow & { count: string | number }>(
        'select count(*)::int as count from public.app_users',
      ),
      this.postgres.query<AuthUserAdminListRow>(
        `select id, email, username, is_test_account, role, status,
                display_name, avatar_url, registration_site,
                vietnamese_author_conversation_enabled, status_reason,
                email_verified_at, last_login_at, created_at, updated_at
         from public.app_users
         order by created_at desc
         limit $1 offset $2`,
        [pageSize, (page - 1) * pageSize],
      ),
    ]);
    return {
      rows: result.rows,
      total: Number(count.rows[0]?.count ?? 0),
    };
  }

  async listActiveAuthors(): Promise<AuthWorkspaceAuthorRow[]> {
    const result = await this.postgres.query<AuthWorkspaceAuthorRow>(
      `select id, email, display_name, role
       from public.app_users
       where role in ('editor', 'admin') and status = 'active'
       order by display_name asc
       limit 200`,
    );
    return result.rows;
  }

  async findActiveAuthor(
    userId: string,
  ): Promise<AuthWorkspaceAuthorRow | null> {
    const result = await this.postgres.query<AuthWorkspaceAuthorRow>(
      `select id, email, display_name, role
       from public.app_users
       where id = $1 and role in ('editor', 'admin') and status = 'active'
       limit 1`,
      [userId],
    );
    return result.rows[0] ?? null;
  }

  async listUserProfileSummaries(
    userIds: string[],
  ): Promise<AuthUserProfileSummaryRow[]> {
    if (userIds.length === 0) return [];
    const result = await this.postgres.query<AuthUserProfileSummaryRow>(
      `select id, display_name, email
       from public.app_users
       where id = any($1::uuid[])`,
      [userIds],
    );
    return result.rows;
  }

  async listWorkspaceProjects(
    ownerUserId: string,
    canAccessAll: boolean,
  ): Promise<AuthProjectRow[]> {
    const result = await this.postgres.query<AuthProjectRow>(
      'select project.id, project.sync_id, project.owner_user_id, project.slug, ' +
        'project.name, project.status, project.active_knowledge_version::float8 as active_knowledge_version, ' +
        'project.sync_revision::float8 as sync_revision, project.created_at, project.updated_at, ' +
        'owner.display_name as owner_display_name, owner.email as owner_email ' +
        'from public.projects project left join public.app_users owner on owner.id = project.owner_user_id ' +
        (canAccessAll ? '' : 'where project.owner_user_id = $1 ') +
        'order by project.updated_at desc',
      canAccessAll ? [] : [ownerUserId],
    );
    return result.rows;
  }

  async findWorkspaceProjectsByRef(
    input: AuthProjectLookupInput,
  ): Promise<AuthProjectRow[]> {
    const values: unknown[] = [input.projectRef];
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
        input.projectRef,
      );
    const predicate = isUuid
      ? input.includeSyncId === false
        ? 'project.id = $1::uuid'
        : '(project.id = $1::uuid or project.sync_id = $1::uuid)'
      : 'project.slug = $1';
    const where = [predicate];
    if (input.ownerUserId) {
      values.push(input.ownerUserId);
      where.push('project.owner_user_id = $' + values.length);
    } else if (input.ownerlessSlugOnly && !isUuid) {
      where.push('project.owner_user_id is null');
    }
    const result = await this.postgres.query<AuthProjectRow>(
      'select project.id, project.sync_id, project.owner_user_id, project.slug, ' +
        'project.name, project.status, project.active_knowledge_version::float8 as active_knowledge_version, ' +
        'project.sync_revision::float8 as sync_revision, project.created_at, project.updated_at, ' +
        'owner.display_name as owner_display_name, owner.email as owner_email ' +
        'from public.projects project left join public.app_users owner on owner.id = project.owner_user_id ' +
        'where ' +
        where.join(' and ') +
        ' order by project.updated_at desc limit 2',
      values,
    );
    return result.rows;
  }

  async createWorkspaceProject(input: {
    ownerUserId: string;
    name: string;
    slug: string;
    syncId?: string;
  }): Promise<AuthProjectRow> {
    const result = await this.postgres.query<AuthProjectRow>(
      'insert into public.projects (owner_user_id, name, slug, status, sync_id) ' +
        "values ($1, $2, $3, 'ACTIVE', coalesce($4::uuid, gen_random_uuid())) " +
        'returning id, sync_id, owner_user_id, slug, name, status, ' +
        'active_knowledge_version::float8 as active_knowledge_version, sync_revision::float8 as sync_revision, ' +
        'created_at, updated_at',
      [input.ownerUserId, input.name, input.slug, input.syncId ?? null],
    );
    const row = result.rows[0];
    if (!row) throw new Error('CLOUD_WORKSPACE_CREATE_FAILED');
    return row;
  }

  async claimLegacyWorkspaceProject(
    ownerUserId: string,
    projectRef: string,
  ): Promise<AuthProjectRow | null> {
    return this.postgres.transaction(async (client) => {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
          projectRef,
        );
      const predicate = isUuid
        ? '(id = $1::uuid or sync_id = $1::uuid)'
        : 'slug = $1';
      const found = await client.query<AuthProjectRow>(
        'select id, sync_id, owner_user_id, slug, name, status, ' +
          'active_knowledge_version::float8 as active_knowledge_version, sync_revision::float8 as sync_revision, ' +
          'created_at, updated_at from public.projects ' +
          'where owner_user_id is null and ' +
          predicate +
          ' limit 2 for update',
        [projectRef],
      );
      if (found.rows.length > 1) throw new Error('AMBIGUOUS_WORKSPACE_REF');
      const row = found.rows[0];
      if (!row) return null;
      const updated = await client.query<AuthProjectRow>(
        'update public.projects set owner_user_id = $2 where id = $1 and owner_user_id is null ' +
          'returning id, sync_id, owner_user_id, slug, name, status, ' +
          'active_knowledge_version::float8 as active_knowledge_version, sync_revision::float8 as sync_revision, ' +
          'created_at, updated_at',
        [row.id, ownerUserId],
      );
      return updated.rows[0] ?? null;
    });
  }

  async listWorkspaceIdeas(filters: {
    ownerUserId?: string;
    status?: string;
    type?: string;
    includeArchive: boolean;
  }): Promise<AuthWorkspaceIdeaRow[]> {
    const where: string[] = [];
    const values: unknown[] = [];
    const add = (clause: string, value: unknown) => {
      values.push(value);
      where.push(clause.replace('?', `$${values.length}`));
    };
    if (filters.ownerUserId)
      add('created_by_user_id = ?::uuid', filters.ownerUserId);
    if (!filters.includeArchive) where.push('is_archived = false');
    if (filters.status) add('status = ?', filters.status);
    if (filters.type) add('type = ?', filters.type);
    const result = await this.postgres.query<AuthWorkspaceIdeaRow>(
      `select ${WORKSPACE_IDEA_SELECT} from public.global_workspace_ideas` +
        (where.length ? ` where ${where.join(' and ')}` : '') +
        ' order by id asc limit 2000',
      values,
    );
    return result.rows;
  }

  async createWorkspaceIdea(
    values: Required<
      Pick<
        AuthWorkspaceIdeaValues,
        | 'title'
        | 'status'
        | 'type'
        | 'scope'
        | 'priority'
        | 'origin'
        | 'tags'
        | 'owner_links'
        | 'summary'
        | 'story_value'
        | 'constraints'
        | 'notes'
      >
    > &
      Pick<AuthWorkspaceIdeaValues, 'created_project_ref'>,
    actorUserId: string,
  ): Promise<AuthWorkspaceIdeaRow> {
    const result = await this.postgres.query<AuthWorkspaceIdeaRow>(
      'insert into public.global_workspace_ideas (title, status, type, scope, priority, origin, tags, ' +
        'owner_links, summary, story_value, constraints, notes, created_project_ref, created_by_user_id, updated_by_user_id) ' +
        'values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::uuid,$14::uuid) ' +
        `returning ${WORKSPACE_IDEA_SELECT}`,
      [
        values.title,
        values.status,
        values.type,
        values.scope,
        values.priority,
        values.origin,
        values.tags,
        values.owner_links,
        values.summary,
        values.story_value,
        values.constraints,
        values.notes,
        values.created_project_ref ?? null,
        actorUserId,
      ],
    );
    const row = result.rows[0];
    if (!row) throw new Error('WORKSPACE_IDEA_CREATE_FAILED');
    return row;
  }

  /** Updates only whitelisted columns; `ownerUserId` scopes the row to its creator. Returns null when no row matches. */
  async updateWorkspaceIdea(
    id: number,
    patch: AuthWorkspaceIdeaValues,
    actorUserId: string,
    ownerUserId?: string,
  ): Promise<AuthWorkspaceIdeaRow | null> {
    const sets = ['updated_by_user_id = $2::uuid', 'updated_at = now()'];
    const values: unknown[] = [id, actorUserId];
    for (const column of WORKSPACE_IDEA_COLUMNS) {
      if (patch[column] === undefined) continue;
      values.push(patch[column]);
      sets.push(`${column} = $${values.length}`);
    }
    let owner = '';
    if (ownerUserId) {
      values.push(ownerUserId);
      owner = ` and created_by_user_id = $${values.length}::uuid`;
    }
    const result = await this.postgres.query<AuthWorkspaceIdeaRow>(
      `update public.global_workspace_ideas set ${sets.join(', ')} where id = $1${owner} ` +
        `returning ${WORKSPACE_IDEA_SELECT}`,
      values,
    );
    return result.rows[0] ?? null;
  }

  async findActiveWorkspaceIdeaOwner(id: number): Promise<string | null> {
    const result = await this.postgres.query<
      QueryResultRow & { created_by_user_id: string }
    >(
      'select created_by_user_id from public.global_workspace_ideas where id = $1 and is_archived = false',
      [id],
    );
    return result.rows[0]?.created_by_user_id ?? null;
  }

  /**
   * Promotes an author's own idea into a new project atomically (project, provenance idea, source link).
   * Throws WORKSPACE_IDEA_AUTHOR_INVALID | WORKSPACE_IDEA_NOT_FOUND | WORKSPACE_IDEA_ALREADY_LINKED.
   */
  async createProjectFromWorkspaceIdea(
    id: number,
    ownerUserId: string,
  ): Promise<string> {
    return this.postgres.transaction(async (client) => {
      const author = await client.query(
        "select 1 from public.app_users where id = $1::uuid and status = 'active' and role in ('editor', 'admin')",
        [ownerUserId],
      );
      if (!author.rows[0]) throw new Error('WORKSPACE_IDEA_AUTHOR_INVALID');

      const found = await client.query<
        QueryResultRow & {
          title: string;
          summary: string;
          story_value: string;
          constraints: string;
          notes: string;
          priority: string;
          created_project_ref: string | null;
        }
      >(
        'select title, summary, story_value, constraints, notes, priority, created_project_ref ' +
          'from public.global_workspace_ideas ' +
          'where id = $1 and created_by_user_id = $2::uuid and is_archived = false for update',
        [id, ownerUserId],
      );
      const idea = found.rows[0];
      if (!idea) throw new Error('WORKSPACE_IDEA_NOT_FOUND');
      if (idea.created_project_ref !== null)
        throw new Error('WORKSPACE_IDEA_ALREADY_LINKED');

      const project = await client.query<QueryResultRow & { id: string }>(
        'insert into public.projects (owner_user_id, name, slug, status) values ($1::uuid, $2, ' +
          "'workspace-idea-' || $3::text || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), 'ACTIVE') " +
          'returning id',
        [ownerUserId, idea.title, id],
      );
      const projectId = project.rows[0]?.id;
      if (!projectId) throw new Error('PROJECT_CREATE_FAILED');

      const sourceKey = `workspace-idea:${id}`;
      await client.query(
        'insert into public.story_ideas (project_id, source_key, title, summary, content_md, status, priority, ' +
          'origin, created_by_type, created_by_id, source_ref, metadata_json) ' +
          "values ($1::uuid, $2, $3, $4, $5, 'INBOX', $6, 'WORKSPACE_IDEA', 'AUTHOR', $7, $2, $8::jsonb)",
        [
          projectId,
          sourceKey,
          idea.title,
          idea.summary,
          `# ${idea.title}\n\n## Tóm tắt\n\n${idea.summary}\n\n## Giá trị truyện\n\n${idea.story_value}` +
            `\n\n## Ràng buộc\n\n${idea.constraints}\n\n## Ghi chú\n\n${idea.notes}`,
          idea.priority,
          ownerUserId,
          JSON.stringify({
            workspaceIdeaId: `WIDEA-${String(id).padStart(4, '0')}`,
          }),
        ],
      );

      // Seed the idea's fields as approved author canon so the AI can build on them immediately.
      const canon = buildWorkspaceIdeaCanon(idea);
      if (canon) {
        const seeded = await client.query<
          QueryResultRow & { result: { id: string } }
        >(
          'select public.sync_story_document_from_author(' +
            'p_project_id => $1::uuid, p_author_id => $2::uuid, p_sync_id => gen_random_uuid(), ' +
            "p_document_type => 'CANON', p_slug => $3, p_title => $4, p_source_ref => $5, " +
            "p_source_status => 'APPROVED', p_content_md => $6, p_content_json => $7::jsonb) as result",
          [
            projectId,
            ownerUserId,
            WORKSPACE_IDEA_CANON_SLUG,
            canon.title,
            WORKSPACE_IDEA_CANON_SOURCE_PATH,
            canon.contentMd,
            JSON.stringify({ source: sourceKey }),
          ],
        );
        // A fresh project has no canon README, so mark the foundation as the canon routing source;
        // otherwise outline proposals fail with CANON_ROUTING_SOURCE_NOT_FOUND.
        const documentId = seeded.rows[0]?.result?.id;
        if (documentId) {
          await client.query(
            'update public.story_documents set metadata_json = metadata_json || ' +
              "jsonb_build_object('canonRouting', true, 'workspaceIdeaSource', $2::text) where id = $1::uuid",
            [documentId, sourceKey],
          );
        }
      }

      await client.query(
        'update public.global_workspace_ideas set created_project_ref = $2, updated_by_user_id = $3::uuid, ' +
          'updated_at = now() where id = $1',
        [id, projectId, ownerUserId],
      );
      return projectId;
    });
  }

  async claimProjectIdempotency(
    projectId: string,
    key: string,
    operation: string,
  ): Promise<{ claimed: boolean; response: unknown }> {
    const inserted = await this.postgres.query<QueryResultRow & { id: string }>(
      'insert into public.gpt_action_idempotency (project_id, idempotency_key, operation) ' +
        'values ($1, $2, $3) on conflict (project_id, idempotency_key) do nothing returning id',
      [projectId, key, operation],
    );
    if (inserted.rows[0]) return { claimed: true, response: null };
    const existing = await this.postgres.query<
      QueryResultRow & { operation: string; response_json: unknown }
    >(
      'select operation, response_json from public.gpt_action_idempotency ' +
        'where project_id = $1 and idempotency_key = $2',
      [projectId, key],
    );
    const row = existing.rows[0];
    if (!row) return { claimed: false, response: null };
    if (row.operation !== operation)
      throw new Error('IDEMPOTENCY_OPERATION_MISMATCH');
    return { claimed: false, response: row.response_json };
  }

  async completeProjectIdempotency(
    projectId: string,
    key: string,
    response: unknown,
    completedAt: string,
  ): Promise<void> {
    await this.postgres.query(
      'update public.gpt_action_idempotency set response_json = $3, completed_at = $4 ' +
        'where project_id = $1 and idempotency_key = $2',
      [projectId, key, response, completedAt],
    );
  }

  async releaseProjectIdempotency(
    projectId: string,
    key: string,
  ): Promise<void> {
    await this.postgres.query(
      'delete from public.gpt_action_idempotency ' +
        'where project_id = $1 and idempotency_key = $2 and completed_at is null',
      [projectId, key],
    );
  }

  async issueStoryKnowledgeVersion(
    projectId: string,
    reason: string,
  ): Promise<number> {
    return this.postgres.transaction(async (client) => {
      const project = await client.query<
        QueryResultRow & { active_knowledge_version: string | number }
      >(
        'select active_knowledge_version from public.projects where id = $1 for update',
        [projectId],
      );
      if (!project.rows[0]) throw new Error('PROJECT_NOT_FOUND');
      const nextVersion = Number(project.rows[0].active_knowledge_version) + 1;
      if (!Number.isSafeInteger(nextVersion) || nextVersion < 1) {
        throw new Error('PROJECT_KNOWLEDGE_VERSION_INVALID');
      }
      await client.query(
        'insert into public.knowledge_versions (project_id, version, hash, reason) ' +
          "values ($1::uuid, $2::bigint, md5($1::uuid::text || ':' || $2::bigint::text || ':' || clock_timestamp()::text), $3)",
        [projectId, nextVersion, reason],
      );
      await client.query(
        'update public.projects set active_knowledge_version = $2 where id = $1',
        [projectId, nextVersion],
      );
      return nextVersion;
    });
  }

  async authenticatePublisherCredential(
    tokenHash: string,
    usedAt: string,
  ): Promise<{
    id: string;
    user_id: string;
    project_id: string;
    open_id: string;
  } | null> {
    if (!/^[a-f0-9]{64}$/.test(tokenHash)) {
      throw new Error('Invalid publisher credential hash');
    }
    const result = await this.postgres.query<
      QueryResultRow & {
        id: string;
        user_id: string;
        project_id: string;
        open_id: string;
      }
    >(
      `update public.gpt_access_credentials as credential
       set last_used_at = $2
       where credential.token_hash = $1
         and credential.project_id is not null
         and credential.revoked_at is null
         and credential.expires_at > $2
         and exists (
           select 1 from public.app_users as owner
           where owner.id = credential.user_id
             and owner.role in ('editor', 'admin')
             and owner.status = 'active'
         )
       returning credential.id, credential.user_id, credential.project_id, credential.open_id`,
      [tokenHash, usedAt],
    );
    return result.rows[0] ?? null;
  }

  async revokePublisherCredentialsForUser(
    userId: string,
    revokedAt: string,
  ): Promise<number> {
    const result = await this.postgres.query(
      'update public.gpt_access_credentials set revoked_at = $2 ' +
        'where user_id = $1 and revoked_at is null',
      [userId, revokedAt],
    );
    return result.rowCount ?? 0;
  }

  async getPublisherCredentialSummary(id: string): Promise<{
    id: string;
    label: string | null;
    open_id: string;
    token_prefix: string;
  } | null> {
    const result = await this.postgres.query<
      QueryResultRow & {
        id: string;
        label: string | null;
        open_id: string;
        token_prefix: string;
      }
    >(
      'select id, label, open_id, token_prefix from public.gpt_access_credentials where id = $1 limit 1',
      [id],
    );
    return result.rows[0] ?? null;
  }

  async listAiProjectCredentialProviders(projectId: string): Promise<string[]> {
    const result = await this.postgres.query<
      QueryResultRow & { provider: string }
    >(
      'select provider from public.ai_project_credentials where project_id = $1',
      [projectId],
    );
    return result.rows.map((row) => row.provider);
  }

  async upsertAiProjectCredential(input: {
    projectId: string;
    provider: 'openai' | 'anthropic';
    ciphertext: string;
    nonce: string;
    authTag: string;
    keyVersion: number;
    updatedByUserId: string;
    updatedAt: string;
  }): Promise<void> {
    await this.postgres.query(
      'insert into public.ai_project_credentials ' +
        '(project_id, provider, ciphertext, nonce, auth_tag, key_version, updated_by_user_id, updated_at) ' +
        'values ($1, $2, $3, $4, $5, $6, $7, $8) ' +
        'on conflict (project_id, provider) do update set ' +
        'ciphertext = excluded.ciphertext, nonce = excluded.nonce, auth_tag = excluded.auth_tag, ' +
        'key_version = excluded.key_version, updated_by_user_id = excluded.updated_by_user_id, updated_at = excluded.updated_at',
      [
        input.projectId,
        input.provider,
        input.ciphertext,
        input.nonce,
        input.authTag,
        input.keyVersion,
        input.updatedByUserId,
        input.updatedAt,
      ],
    );
  }

  async deleteAiProjectCredential(
    projectId: string,
    provider: 'openai' | 'anthropic',
  ): Promise<boolean> {
    const result = await this.postgres.query(
      'delete from public.ai_project_credentials where project_id = $1 and provider = $2',
      [projectId, provider],
    );
    return result.rowCount === 1;
  }

  async getAiProjectCredential(
    projectId: string,
    provider: 'openai' | 'anthropic',
  ): Promise<AuthAiProjectCredentialRow | null> {
    const result = await this.postgres.query<AuthAiProjectCredentialRow>(
      'select project_id, provider, ciphertext, nonce, auth_tag, key_version, updated_by_user_id, updated_at ' +
        'from public.ai_project_credentials where project_id = $1 and provider = $2 limit 1',
      [projectId, provider],
    );
    return result.rows[0] ?? null;
  }

  async getProjectOwner(projectId: string): Promise<{
    id: string;
    owner_user_id: string | null;
    slug: string;
    name: string;
  } | null> {
    const result = await this.postgres.query<
      QueryResultRow & {
        id: string;
        owner_user_id: string | null;
        slug: string;
        name: string;
      }
    >(
      'select id, owner_user_id, slug, name from public.projects where id = $1 limit 1',
      [projectId],
    );
    return result.rows[0] ?? null;
  }

  async listProjectSummariesByIds(projectIds: string[]): Promise<
    Array<{
      id: string;
      name: string;
      slug: string;
      owner_user_id: string | null;
    }>
  > {
    if (!projectIds.length) return [];
    const result = await this.postgres.query<
      QueryResultRow & {
        id: string;
        name: string;
        slug: string;
        owner_user_id: string | null;
      }
    >(
      'select id, name, slug, owner_user_id from public.projects where id = any($1::uuid[])',
      [projectIds],
    );
    return result.rows;
  }

  async getProjectLearningPreference(projectId: string): Promise<{
    ai_supporter_learning_enabled: boolean;
    ai_supporter_learning_updated_at: string | null;
  } | null> {
    const result = await this.postgres.query<
      QueryResultRow & {
        ai_supporter_learning_enabled: boolean;
        ai_supporter_learning_updated_at: string | null;
      }
    >(
      'select ai_supporter_learning_enabled, ai_supporter_learning_updated_at ' +
        'from public.projects where id = $1 limit 1',
      [projectId],
    );
    return result.rows[0] ?? null;
  }

  async setProjectLearningPreference(
    projectId: string,
    enabled: boolean,
    updatedAt: string,
  ): Promise<{
    ai_supporter_learning_enabled: boolean;
    ai_supporter_learning_updated_at: string | null;
  } | null> {
    const result = await this.postgres.query<
      QueryResultRow & {
        ai_supporter_learning_enabled: boolean;
        ai_supporter_learning_updated_at: string | null;
      }
    >(
      'update public.projects set ai_supporter_learning_enabled = $2, ' +
        'ai_supporter_learning_updated_at = $3 where id = $1 ' +
        'returning ai_supporter_learning_enabled, ai_supporter_learning_updated_at',
      [projectId, enabled, updatedAt],
    );
    return result.rows[0] ?? null;
  }

  async createWorkspaceOwnerTransferRequest(input: {
    projectId: string;
    currentOwnerUserId: string;
    requestedOwnerUserId: string;
    requestedByUserId: string;
  }): Promise<void> {
    await this.postgres.transaction(async (client) => {
      const admin = await client.query(
        "select 1 from public.app_users where id = $1 and status = 'active' and role = 'admin'",
        [input.requestedByUserId],
      );
      if (!admin.rowCount)
        throw new Error('WORKSPACE_OWNER_TRANSFER_ADMIN_REQUIRED');

      const project = await client.query<
        QueryResultRow & { owner_user_id: string | null }
      >('select owner_user_id from public.projects where id = $1 for update', [
        input.projectId,
      ]);
      if (!project.rowCount)
        throw new Error('WORKSPACE_OWNER_TRANSFER_NOT_FOUND');
      if (project.rows[0]?.owner_user_id !== input.currentOwnerUserId) {
        throw new Error('WORKSPACE_OWNER_TRANSFER_OWNER_CHANGED');
      }
      if (input.currentOwnerUserId === input.requestedOwnerUserId) {
        throw new Error('WORKSPACE_OWNER_TRANSFER_TARGET_UNCHANGED');
      }

      const target = await client.query(
        "select 1 from public.app_users where id = $1 and status = 'active' and role in ('editor', 'admin')",
        [input.requestedOwnerUserId],
      );
      if (!target.rowCount)
        throw new Error('WORKSPACE_OWNER_TRANSFER_TARGET_INVALID');

      await client.query(
        'insert into public.workspace_owner_transfer_requests (project_id, current_owner_user_id, requested_owner_user_id, requested_by_user_id) values ($1, $2, $3, $4)',
        [
          input.projectId,
          input.currentOwnerUserId,
          input.requestedOwnerUserId,
          input.requestedByUserId,
        ],
      );
    });
  }

  async listWorkspaceOwnerTransferRequests(
    scope: {
      currentOwnerUserId?: string;
      pendingOnly?: boolean;
    } = {},
  ): Promise<AuthWorkspaceOwnerTransferRow[]> {
    const values: unknown[] = [];
    const where: string[] = [];
    if (scope.currentOwnerUserId) {
      values.push(scope.currentOwnerUserId);
      where.push('request.current_owner_user_id = $' + values.length);
    }
    if (scope.pendingOnly) where.push("request.status = 'PENDING'");
    const whereSql = where.length ? 'where ' + where.join(' and ') : '';
    const result = await this.postgres.query<AuthWorkspaceOwnerTransferRow>(
      'select request.id, request.project_id, request.current_owner_user_id, ' +
        'request.requested_owner_user_id, request.requested_by_user_id, request.status, request.created_at, ' +
        'project.name as project_name, project.slug as project_slug, ' +
        'owner.display_name as requested_owner_display_name, owner.email as requested_owner_email ' +
        'from public.workspace_owner_transfer_requests request ' +
        'join public.projects project on project.id = request.project_id ' +
        'left join public.app_users owner on owner.id = request.requested_owner_user_id ' +
        whereSql +
        ' order by request.created_at desc',
      values,
    );
    return result.rows;
  }

  async decideWorkspaceOwnerTransferRequest(
    requestId: string,
    currentOwnerUserId: string,
    decision: 'APPROVE' | 'REJECT',
  ): Promise<void> {
    if (decision !== 'APPROVE' && decision !== 'REJECT') {
      throw new Error('WORKSPACE_OWNER_TRANSFER_DECISION_INVALID');
    }
    await this.postgres.transaction(async (client) => {
      const request = await client.query<{
        id: string;
        project_id: string;
        current_owner_user_id: string;
        requested_owner_user_id: string;
        status: 'PENDING' | 'APPROVED' | 'REJECTED';
      }>(
        'select id, project_id, current_owner_user_id, requested_owner_user_id, status ' +
          'from public.workspace_owner_transfer_requests where id = $1 for update',
        [requestId],
      );
      const transfer = request.rows[0];
      if (!transfer) throw new Error('WORKSPACE_OWNER_TRANSFER_NOT_FOUND');
      if (transfer.status !== 'PENDING')
        throw new Error('WORKSPACE_OWNER_TRANSFER_NOT_PENDING');
      if (transfer.current_owner_user_id !== currentOwnerUserId) {
        throw new Error('WORKSPACE_OWNER_TRANSFER_FORBIDDEN');
      }

      const project = await client.query<
        QueryResultRow & { owner_user_id: string | null }
      >('select owner_user_id from public.projects where id = $1 for update', [
        transfer.project_id,
      ]);
      if (project.rows[0]?.owner_user_id !== currentOwnerUserId) {
        throw new Error('WORKSPACE_OWNER_TRANSFER_OWNER_CHANGED');
      }

      if (decision === 'APPROVE') {
        const target = await client.query(
          "select 1 from public.app_users where id = $1 and status = 'active' and role in ('editor', 'admin')",
          [transfer.requested_owner_user_id],
        );
        if (!target.rowCount)
          throw new Error('WORKSPACE_OWNER_TRANSFER_TARGET_INVALID');
        await client.query(
          'update public.projects set owner_user_id = $2 where id = $1',
          [transfer.project_id, transfer.requested_owner_user_id],
        );
      }

      const status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      await client.query(
        'update public.workspace_owner_transfer_requests set status = $2, decided_at = now() where id = $1',
        [requestId, status],
      );
      await client.query(
        "insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata) values ($1, $2, 'projects', $3, $4::jsonb)",
        [
          currentOwnerUserId,
          'workspace.owner_transfer.' + decision.toLowerCase(),
          transfer.project_id,
          JSON.stringify({
            requestId,
            previousOwnerUserId: currentOwnerUserId,
            nextOwnerUserId:
              decision === 'APPROVE' ? transfer.requested_owner_user_id : null,
          }),
        ],
      );
    });
  }

  async findTestAccount(
    identifier: string,
    column: 'email' | 'username',
  ): Promise<TestAccountLookup | null> {
    const result = await this.postgres.query<
      TestAccountLookup & QueryResultRow
    >(
      `select id, email
       from public.app_users
       where ${column} = $1 and is_test_account = true
       limit 1`,
      [identifier],
    );
    return result.rows[0] ?? null;
  }

  async consumeLoginAttempt(
    keyHash: string,
    limit: number,
    windowSeconds: number,
  ): Promise<boolean> {
    if (!/^[a-f0-9]{64}$/.test(keyHash)) {
      throw new Error('Invalid login attempt key hash');
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new Error('Invalid login attempt limit');
    }
    if (
      !Number.isInteger(windowSeconds) ||
      windowSeconds < 1 ||
      windowSeconds > 86_400
    ) {
      throw new Error('Invalid login attempt window');
    }

    const result = await this.postgres.query<
      QueryResultRow & { attempts: number }
    >(
      `insert into public.auth_login_attempts (key_hash, attempts, expires_at)
       values ($1, 1, now() + make_interval(secs => $2))
       on conflict (key_hash) do update
       set attempts = case
             when public.auth_login_attempts.expires_at <= now() then 1
             else public.auth_login_attempts.attempts + 1
           end,
           expires_at = case
             when public.auth_login_attempts.expires_at <= now()
               then now() + make_interval(secs => $2)
             else public.auth_login_attempts.expires_at
           end
       returning attempts`,
      [keyHash, windowSeconds],
    );
    return Number(result.rows[0]?.attempts ?? limit + 1) <= limit;
  }

  async revokeSession(fingerprint: string): Promise<void> {
    await this.postgres.query(
      `insert into public.revoked_auth_sessions (session_fingerprint, revoked_at)
       values ($1, now())
       on conflict (session_fingerprint)
       do update set revoked_at = excluded.revoked_at`,
      [fingerprint],
    );
  }

  async isSessionRevoked(fingerprint: string): Promise<boolean> {
    const result = await this.postgres.query<
      QueryResultRow & { exists: boolean }
    >(
      `select exists (
         select 1 from public.revoked_auth_sessions
         where session_fingerprint = $1
       ) as exists`,
      [fingerprint],
    );
    return result.rows[0]?.exists === true;
  }

  async updateProfile(
    userId: string,
    updates: {
      displayName: string | null;
      avatarUrl: string | null;
      conversationPreference: boolean | null;
    },
  ): Promise<boolean> {
    const result = await this.postgres.query(
      `update public.app_users
       set display_name = $2,
           avatar_url = $3,
           vietnamese_author_conversation_enabled =
             coalesce($4, vietnamese_author_conversation_enabled),
           updated_at = now()
       where id = $1`,
      [
        userId,
        updates.displayName,
        updates.avatarUrl,
        updates.conversationPreference,
      ],
    );
    return result.rowCount === 1;
  }

  async setAuthorConversationPreference(
    userId: string,
    enabled: boolean,
  ): Promise<boolean> {
    const result = await this.postgres.query(
      `update public.app_users
       set vietnamese_author_conversation_enabled = $2,
           updated_at = now()
       where id = $1`,
      [userId, enabled],
    );
    return result.rowCount === 1;
  }

  async updateAvatar(userId: string, avatarUrl: string): Promise<boolean> {
    const result = await this.postgres.query(
      `update public.app_users
       set avatar_url = $2, updated_at = now()
       where id = $1`,
      [userId, avatarUrl],
    );
    return result.rowCount === 1;
  }

  async requestAuthorAccess(userId: string): Promise<void> {
    await this.postgres.query(
      `insert into public.author_access_requests (user_id, requested_role, status)
       values ($1, 'editor', 'PENDING')
       on conflict (user_id) where status = 'PENDING' do nothing`,
      [userId],
    );
  }

  async listLoginHistory(userId: string): Promise<AuthLoginEventRow[]> {
    const result = await this.postgres.query<AuthLoginEventRow>(
      `select id, ip_address, user_agent, created_at
       from public.app_user_login_events
       where user_id = $1
       order by created_at desc
       limit 10`,
      [userId],
    );
    return result.rows;
  }

  async recordLoginEvent(
    userId: string,
    ipAddress: string | null,
    userAgent: string | null,
  ): Promise<void> {
    await this.postgres.transaction(async (client) => {
      const updated = await client.query(
        `update public.app_users
         set last_login_at = now(), updated_at = now()
         where id = $1`,
        [userId],
      );
      if (updated.rowCount !== 1) {
        throw new Error('Cannot record login for a missing app user');
      }
      await client.query(
        `insert into public.app_user_login_events
          (user_id, ip_address, user_agent, created_at)
         values ($1, $2, $3, now())`,
        [userId, ipAddress, userAgent],
      );
    });
  }

  async updateUserStatus(
    id: string,
    status: 'active' | 'locked' | 'disabled',
    reason: string | null,
    adminId: string,
  ): Promise<
    QueryResultRow & {
      id: string;
      email: string | null;
      status: string;
      status_reason: string | null;
      status_updated_at: string | null;
    }
  > {
    return this.postgres.transaction(async (client) => {
      const result = await client.query<
        QueryResultRow & {
          id: string;
          email: string | null;
          status: string;
          status_reason: string | null;
          status_updated_at: string | null;
        }
      >(
        `update public.app_users
         set status = $2,
             status_reason = $3,
             status_updated_at = now(),
             updated_at = now()
         where id = $1
         returning id, email, status, status_reason, status_updated_at`,
        [id, status, reason],
      );
      const user = result.rows[0];
      if (!user) throw new Error('User was not found');
      await client.query(
        `insert into public.audit_logs
          (actor_id, action, entity_type, entity_id, metadata)
         values ($1, 'admin.user.status.update', 'app_user', $2, $3::jsonb)`,
        [adminId, id, JSON.stringify({ status, reason })],
      );
      return user;
    });
  }

  async updateUserRole(
    id: string,
    role: 'reader' | 'editor' | 'admin',
    adminId: string,
  ): Promise<
    QueryResultRow & {
      id: string;
      email: string | null;
      display_name: string | null;
      registration_site: string | null;
      role: string;
      status: string;
      updated_at: string;
    }
  > {
    return this.postgres.transaction(async (client) => {
      const result = await client.query<
        QueryResultRow & {
          id: string;
          email: string | null;
          display_name: string | null;
          registration_site: string | null;
          role: string;
          status: string;
          updated_at: string;
        }
      >(
        `update public.app_users
         set role = $2, updated_at = now()
         where id = $1
         returning id, email, display_name, registration_site, role, status, updated_at`,
        [id, role],
      );
      if (!result.rows[0]) throw new Error('User was not found');
      if (role !== 'reader') {
        await client.query(
          `update public.author_access_requests
           set status = 'APPROVED',
               reviewed_by = $2,
               reviewed_at = now(),
               review_note = 'Role granted directly by admin'
           where user_id = $1 and status = 'PENDING'`,
          [id, adminId],
        );
      }
      await client.query(
        `insert into public.audit_logs
          (actor_id, action, entity_type, entity_id, metadata)
         values ($1, 'admin.user.role.update', 'app_user', $2, $3::jsonb)`,
        [adminId, id, JSON.stringify({ role })],
      );
      return result.rows[0];
    });
  }

  async listAuthorAccessRequests(
    limit = 200,
  ): Promise<AuthorAccessRequestRow[]> {
    const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
    const result = await this.postgres.query<AuthorAccessRequestRow>(
      `select id, user_id, requested_role, status, requested_at,
              reviewed_by, reviewed_at, review_note
       from public.author_access_requests
       order by requested_at desc
       limit $1`,
      [safeLimit],
    );
    return result.rows;
  }

  async reviewAuthorAccessRequest(
    requestId: string,
    adminId: string,
    decision: 'APPROVED' | 'REJECTED',
    note: string | null,
  ): Promise<AuthorAccessRequestRow> {
    return this.postgres.transaction(async (client) => {
      const admin = await client.query(
        `select 1 from public.app_users
         where id = $1 and role = 'admin' and status = 'active'`,
        [adminId],
      );
      if (admin.rowCount !== 1) throw new Error('ADMIN_REQUIRED');

      const pending = await client.query<AuthorAccessRequestRow>(
        `select id, user_id, requested_role, status, requested_at,
                reviewed_by, reviewed_at, review_note
         from public.author_access_requests
         where id = $1 and status = 'PENDING'
         for update`,
        [requestId],
      );
      const row = pending.rows[0];
      if (!row) throw new Error('AUTHOR_ACCESS_REQUEST_NOT_PENDING');

      if (decision === 'APPROVED') {
        const updatedUser = await client.query(
          `update public.app_users
           set role = case when role = 'admin' then role else 'editor' end,
               updated_at = now()
           where id = $1 and status = 'active'`,
          [row.user_id],
        );
        if (updatedUser.rowCount !== 1) throw new Error('ACTIVE_USER_REQUIRED');
      }

      const updated = await client.query<AuthorAccessRequestRow>(
        `update public.author_access_requests
         set status = $2, reviewed_by = $3, reviewed_at = now(),
             review_note = $4
         where id = $1
         returning id, user_id, requested_role, status, requested_at,
                   reviewed_by, reviewed_at, review_note`,
        [requestId, decision, adminId, note?.trim().slice(0, 2000) || null],
      );
      await client.query(
        `insert into public.audit_logs
          (actor_id, action, entity_type, entity_id, metadata)
         values ($1, 'author_access_request.review', 'author_access_request', $2, $3::jsonb)`,
        [
          adminId,
          requestId,
          JSON.stringify({ decision, targetUserId: row.user_id }),
        ],
      );
      return updated.rows[0];
    });
  }

  async recordAuditLog(
    actorId: string | null,
    action: string,
    entityType: string,
    entityId: string | null,
    metadata: unknown,
    extra: {
      projectId?: string | null;
      actorType?: string | null;
      actorExternalId?: string | null;
      storyTargetType?: string | null;
      storyTargetId?: string | null;
      payloadJson?: unknown;
    } = {},
  ): Promise<void> {
    await this.postgres.query(
      `insert into public.audit_logs
        (actor_id, action, entity_type, entity_id, metadata, project_id,
         actor_type, actor_external_id, story_target_type, story_target_id,
         payload_json)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11::jsonb)`,
      [
        actorId,
        action,
        entityType,
        entityId,
        JSON.stringify(metadata ?? {}),
        extra.projectId ?? null,
        extra.actorType ?? null,
        extra.actorExternalId ?? null,
        extra.storyTargetType ?? null,
        extra.storyTargetId ?? null,
        extra.payloadJson === undefined
          ? null
          : JSON.stringify(extra.payloadJson),
      ],
    );
  }

  async listAuditLogs(limit = 200): Promise<AuthAuditLogRow[]> {
    const safeLimit = Math.max(1, Math.min(1000, Math.trunc(limit)));
    const result = await this.postgres.query<AuthAuditLogRow>(
      `select id, actor_id, action, entity_type, entity_id, metadata,
              created_at, project_id, actor_type, actor_external_id,
              story_target_type, story_target_id, payload_json
       from public.audit_logs
       order by created_at desc
       limit $1`,
      [safeLimit],
    );
    return result.rows;
  }

  async listAuditLogsPage(
    page: number,
    pageSize: number,
  ): Promise<{ rows: AuthAuditLogRow[]; total: number }> {
    if (!Number.isInteger(page) || page < 1 || page > 100_000) {
      throw new Error('Invalid audit-list page');
    }
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      throw new Error('Invalid audit-list page size');
    }
    const [count, result] = await Promise.all([
      this.postgres.query<QueryResultRow & { count: string | number }>(
        'select count(*)::int as count from public.audit_logs',
      ),
      this.postgres.query<AuthAuditLogRow>(
        `select id, actor_id, action, entity_type, entity_id, metadata,
                created_at, project_id, actor_type, actor_external_id,
                story_target_type, story_target_id, payload_json
         from public.audit_logs
         order by created_at desc
         limit $1 offset $2`,
        [pageSize, (page - 1) * pageSize],
      ),
    ]);
    return { rows: result.rows, total: Number(count.rows[0]?.count ?? 0) };
  }

  async listAuditLogEntityNotes(
    entityType: string,
    entityId: string,
    actionLike: string,
    limit = 50,
  ): Promise<AuthAuditLogNoteRow[]> {
    const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit)));
    const result = await this.postgres.query<AuthAuditLogNoteRow>(
      `select action, actor_id, metadata, created_at
       from public.audit_logs
       where entity_type = $1 and entity_id = $2 and action ilike $3
       order by created_at desc
       limit $4`,
      [entityType, entityId, `%${actionLike}%`, safeLimit],
    );
    return result.rows;
  }

  async listStoryGptReadReceipts(
    projectId: string,
    chatSessionHash: string,
    oauthClientId: string,
  ): Promise<AuthStoryGptReceiptRow[]> {
    const result = await this.postgres.query<AuthStoryGptReceiptRow>(
      `select action, story_target_type, story_target_id, payload_json,
              created_at
       from public.audit_logs
       where project_id = $1
         and action = any($2::text[])
         and payload_json @> jsonb_build_object(
           'chatSessionHash', $3::text,
           'oauthClientId', $4::text
         )
       order by created_at desc
       limit 1000`,
      [
        projectId,
        ['story.gpt.document.read', 'story.gpt.entity.read'],
        chatSessionHash,
        oauthClientId,
      ],
    );
    return result.rows;
  }

  async findUserByUsername(
    username: string,
  ): Promise<(QueryResultRow & { id: string }) | null> {
    const result = await this.postgres.query<QueryResultRow & { id: string }>(
      'select id from public.app_users where username = $1 limit 1',
      [username],
    );
    return result.rows[0] ?? null;
  }

  async configureTestAccount(
    id: string,
    username: string,
    displayName: string | null,
  ): Promise<QueryResultRow & { id: string; username: string; role: string }> {
    const result = await this.postgres.query<
      QueryResultRow & { id: string; username: string; role: string }
    >(
      `update public.app_users
       set username = $2, is_test_account = true, role = 'editor',
           display_name = coalesce($3, display_name), updated_at = now()
       where id = $1
       returning id, username, role`,
      [id, username, displayName],
    );
    if (!result.rows[0]) throw new Error('Test account profile was not found');
    return result.rows[0];
  }

  async markPendingAuthorRequestsApproved(
    userId: string,
    adminId: string,
  ): Promise<void> {
    await this.postgres.query(
      `update public.author_access_requests
       set status = 'APPROVED', reviewed_by = $2, reviewed_at = now(),
           review_note = 'Role granted directly by admin'
       where user_id = $1 and status = 'PENDING'`,
      [userId, adminId],
    );
  }

  async deleteAppUser(id: string): Promise<void> {
    await this.postgres.query('delete from public.app_users where id = $1', [
      id,
    ]);
  }

  async findAppUser(id: string): Promise<AuthAppUserRow | null> {
    const result = await this.postgres.query<AuthAppUserRow>(
      `select id, email, username, is_test_account, role, status,
              display_name, avatar_url, registration_site,
              vietnamese_author_conversation_enabled
       from public.app_users
       where id = $1
       limit 1`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async bootstrapAppUser(
    id: string,
    email: string | null,
    registrationSite: string,
  ): Promise<AuthAppUserRow> {
    return this.postgres.transaction(async (client) => {
      await client.query(
        `insert into public.app_users as current_user_profile (id, email, registration_site)
         values ($1, $2, $3)
         on conflict (id) do update
         set email = coalesce(excluded.email, current_user_profile.email),
             updated_at = now()`,
        [id, email, registrationSite],
      );
      const result = await client.query<AuthAppUserRow>(
        `select id, email, username, is_test_account, role, status,
                display_name, avatar_url, registration_site,
                vietnamese_author_conversation_enabled
         from public.app_users
         where id = $1`,
        [id],
      );
      if (!result.rows[0]) throw new Error('Could not create user profile');
      return result.rows[0];
    });
  }

  /**
   * Resolves the app user for a verified Supabase Auth identity. A Supabase
   * project switch issues new auth UUIDs, so an unknown auth id is linked to the
   * existing row with the same email (only when Supabase confirmed that email)
   * instead of creating a duplicate, empty profile.
   */
  async resolveAppUserForAuth(
    authUserId: string,
    email: string | null,
    emailVerified: boolean,
    registrationSite: string,
  ): Promise<AuthAppUserRow> {
    const columns = `id, email, username, is_test_account, role, status,
                     display_name, avatar_url, registration_site,
                     vietnamese_author_conversation_enabled`;
    const normalizedEmail = email?.trim().toLowerCase() || null;
    return this.postgres.transaction(async (client) => {
      const byAuth = await client.query<AuthAppUserRow>(
        `select ${columns} from public.app_users
         where id = $1 or auth_user_id = $1
         order by (id = $1) desc
         limit 1`,
        [authUserId],
      );
      if (byAuth.rows[0]) return byAuth.rows[0];

      if (normalizedEmail && emailVerified) {
        const linked = await client.query<AuthAppUserRow>(
          `update public.app_users
           set auth_user_id = $1, updated_at = now()
           where lower(email) = $2
           returning ${columns}`,
          [authUserId, normalizedEmail],
        );
        if (linked.rows[0]) return linked.rows[0];
      }

      await client.query(
        `insert into public.app_users (id, email, registration_site)
         values ($1, $2, $3)
         on conflict do nothing`,
        [authUserId, normalizedEmail, registrationSite],
      );
      const created = await client.query<AuthAppUserRow>(
        `select ${columns} from public.app_users where id = $1`,
        [authUserId],
      );
      // Email already owned by another row but not verified by Supabase.
      if (!created.rows[0])
        throw new Error('APP_USER_EMAIL_UNVERIFIED_CONFLICT');
      return created.rows[0];
    });
  }

  async updateRegistrationSiteIfUnknown(
    id: string,
    registrationSite: string,
  ): Promise<string | null> {
    const updated = await this.postgres.query<
      QueryResultRow & { registration_site: string | null }
    >(
      `update public.app_users
       set registration_site = $2, updated_at = now()
       where id = $1 and registration_site = 'unknown'
       returning registration_site`,
      [id, registrationSite],
    );
    if (updated.rows[0]) return updated.rows[0].registration_site;

    const current = await this.postgres.query<
      QueryResultRow & { registration_site: string | null }
    >('select registration_site from public.app_users where id = $1', [id]);
    return current.rows[0]?.registration_site ?? null;
  }
}
