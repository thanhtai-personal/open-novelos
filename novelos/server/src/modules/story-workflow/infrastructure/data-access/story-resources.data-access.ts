import { ConflictException, Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';
import { isGptPluginOnlySkillName } from '@server/root/modules/story-workflow/skill-surface.policy';
import { builtInGlobalChapterSkill } from '@server/root/modules/story-workflow/builtin-chapter-skill-catalog';
import type { NodeSkillProvenance } from '@server/root/modules/story-workflow/story-skill-provenance.policy';
import {
  storyResourceScopePriority,
  storyResourceVisibilityFilter,
  type StoryResourceScope,
} from '@server/root/modules/story-workflow/story-resource-scope.util';

export type SkillCatalogRow = {
  id: string;
  project_id: string | null;
  owner_user_id: string | null;
  resource_scope: StoryResourceScope;
  slug: string;
  name: string;
  description: string;
  domain: string;
  category: string;
  status: string;
  version: number;
  retrieval_json: Record<string, unknown>;
  tags: string[];
  priority: number;
  source_ref: string | null;
  source_hash: string | null;
  created_by_type: string;
  promotion_status: string;
  updated_at: string;
};

export type SkillRow = SkillCatalogRow & {
  instruction_md: string;
  reference_files_json?: Record<string, string>;
  input_schema_json: Record<string, unknown>;
  output_schema_json: Record<string, unknown>;
};

export type SkillReadReceiptInput = {
  projectId: string;
  userId: string;
  oauthClientId: string;
  chatSessionHash: string;
  skillId: string;
  skillVersion: number;
};

export type IdeaRow = {
  id: string;
  source_key: string | null;
  sync_id: string;
  title: string;
  summary: string;
  content_md: string;
  status: string;
  creative_scope: 'GENERAL' | 'WORLD_INITIAL' | 'MOTIF' | 'SCENE';
  priority: string;
  tags: string[];
  characters: string[];
  locations: string[];
  arc_refs: string[];
  theme_refs: string[];
  source: string | null;
  origin: string | null;
  source_ref: string | null;
  metadata_json: Record<string, unknown>;
  updated_at: string;
};

export type StyleRow = {
  id: string;
  project_id: string | null;
  owner_user_id: string | null;
  resource_scope: StoryResourceScope;
  source_key: string;
  sync_id: string;
  name: string;
  summary: string;
  instruction_md: string;
  resource_kind: 'STYLE_PROFILE' | 'SCENE_DESCRIPTION';
  status: string;
  tags: string[];
  genre_refs: string[];
  applicable_contexts: string[];
  avoid_contexts: string[];
  priority: number;
  source_ref: string | null;
  updated_at: string;
  metadata_json: Record<string, unknown>;
  /** bigint revision bumped on every update; node-postgres returns it as a string. */
  sync_revision: number | string;
};

export type MotifRow = {
  id: string;
  project_id: string | null;
  owner_user_id: string | null;
  resource_scope: StoryResourceScope;
  source_key: string | null;
  sync_id: string;
  name: string;
  summary: string;
  description_md: string;
  category: string;
  status: string;
  tags: string[];
  applicable_contexts: string[];
  avoid_contexts: string[];
  compatible_motifs: string[];
  conflicting_motifs: string[];
  repetition_family: string | null;
  usage_count: number;
  last_used_at: string | null;
  overuse_warning_threshold: number;
  source_ref: string | null;
  updated_at: string;
};

export type MotifSummaryRow = Omit<MotifRow, 'description_md'>;

export type StoryResourceUsageRow = {
  artifact_type: 'DOCUMENT_VERSION' | 'ENTITY_VERSION' | 'IDEA';
  artifact_id: string;
  resource_type: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE';
  resource_id: string;
  resource_version: number | null;
  usage_json: Record<string, unknown>;
  review_outcome: 'APPROVED' | 'REJECTED' | null;
  reviewed_at: string | null;
  approved_at: string | null;
  created_at: string;
};

export type StoryResourceFeedbackRow = {
  resource_type: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE';
  resource_id: string;
  effect: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL' | 'UNKNOWN';
  reason_code: string | null;
  created_at: string;
};

export type StoryResourceEventType =
  | 'RETRIEVED'
  | 'RECOMMENDED'
  | 'SELECTED'
  | 'LOADED'
  // A skill load for statistics, audit, or skill editing (purpose=ADMIN).
  // Recorded for telemetry but never counted toward usageCount.
  | 'LOADED_ADMIN'
  | 'APPLIED'
  | 'APPROVED'
  | 'REJECTED'
  | 'POSITIVE_FEEDBACK'
  | 'NEGATIVE_FEEDBACK';

const SKILL_CATALOG_FIELDS =
  'id,project_id,owner_user_id,resource_scope,slug,name,description,domain,category,status,version,retrieval_json,tags,priority,source_ref,source_hash,created_by_type,promotion_status,updated_at';
const SKILL_DETAIL_FIELDS = `${SKILL_CATALOG_FIELDS},instruction_md,reference_files_json,input_schema_json,output_schema_json`;
const MOTIF_LIST_FIELDS =
  'id,project_id,owner_user_id,resource_scope,source_key,sync_id,name,summary,category,status,tags,applicable_contexts,avoid_contexts,compatible_motifs,conflicting_motifs,repetition_family,usage_count,last_used_at,overuse_warning_threshold,source_ref,updated_at';
const MOTIF_FIELDS = `${MOTIF_LIST_FIELDS},description_md`;
const STYLE_FIELDS =
  'id,project_id,owner_user_id,resource_scope,source_key,sync_id,name,summary,instruction_md,resource_kind,status,tags,genre_refs,applicable_contexts,avoid_contexts,priority,source_ref,updated_at,metadata_json,sync_revision';

@Injectable()
export class StoryResourcesDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  /**
   * MCP-triggered, narrowly scoped repair: register one trusted checked-in
   * GLOBAL chapter skill only when there is NO GLOBAL row for that slug.
   * Never overwrite ACTIVE, DEPRECATED, ARCHIVED or administratively managed
   * versions, and never derive a GLOBAL skill from a project/user payload.
   * Existing service-role configuration is used by the API itself; operators
   * do not need Production database credentials or ad hoc SQL.
   */
  async restoreMissingBuiltInGlobalChapterSkill(
    slug: string,
  ): Promise<boolean> {
    const builtin = builtInGlobalChapterSkill(slug);
    if (!builtin) return false;
    const client = this.supabase.createServiceRoleClient();
    const { data: existing, error: lookupError } = await client
      .from('story_skills')
      .select('id')
      .is('project_id', null)
      .is('owner_user_id', null)
      .eq('slug', slug)
      .limit(1);
    if (lookupError) throw mapStoryDatabaseError(lookupError);
    if (existing?.length) return false;

    const { error: insertError } = await client.from('story_skills').insert({
      ...builtin,
      project_id: null,
      owner_user_id: null,
      created_by_type: 'SYNC',
    });
    // Multiple MCP requests may discover the same missing GLOBAL skill.
    // A unique version conflict means another request won the race; its
    // canonical row is re-read by the caller instead of overwriting it.
    if (insertError && insertError.code !== '23505') {
      throw mapStoryDatabaseError(insertError);
    }
    return !insertError;
  }

  async listSkillCatalog(projectId: string, ownerUserId: string | null = null) {
    const client = this.supabase.createServiceRoleClient();
    const rows: SkillCatalogRow[] = [];
    for (let offset = 0; ; offset += 250) {
      const { data, error } = await client
        .from('story_skills')
        .select(SKILL_CATALOG_FIELDS)
        .eq('domain', 'STORY')
        .or(storyResourceVisibilityFilter(projectId, ownerUserId))
        .order('id', { ascending: true })
        .range(offset, offset + 249);
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as SkillCatalogRow[];
      rows.push(...page.filter((row) => !isGptPluginOnlySkillName(row.name)));
      if (page.length < 250) break;
    }
    return rows;
  }

  /**
   * Bounded skill inventory: the visibility rules, filters, ordering, count and
   * page window all execute in PostgREST rather than after loading the catalog.
   */
  async pageSkillCatalog(
    projectId: string,
    ownerUserId: string | null,
    options: {
      page?: number;
      pageSize?: number;
      statuses?: string[];
      categories?: string[];
      tags?: string[];
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    } = {},
  ): Promise<{ rows: SkillCatalogRow[]; total: number }> {
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 20));
    const sortColumns: Record<string, string> = {
      name: 'name',
      category: 'category',
      status: 'status',
      priority: 'priority',
      version: 'version',
      updatedAt: 'updated_at',
    };
    const sortColumn = sortColumns[options.sortBy ?? 'name'] ?? 'name';
    const ascending = (options.sortOrder ?? 'asc') === 'asc';
    let request = this.supabase
      .createServiceRoleClient()
      .from('story_skills')
      .select(SKILL_CATALOG_FIELDS, { count: 'exact' })
      .eq('domain', 'STORY')
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .not(
        'name',
        'in',
        '("novelos-author-workflow","novelos-outline-workflow","novelos-chapter-continuity","novelos-review-actions","novelos-vietnamese-author-conversation")',
      );
    if (options.statuses?.length)
      request = request.in('status', options.statuses);
    if (options.categories?.length)
      request = request.in('category', options.categories);
    if (options.tags?.length) request = request.overlaps('tags', options.tags);
    const offset = (page - 1) * pageSize;
    const { data, error, count } = await request
      .order(sortColumn, { ascending })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw mapStoryDatabaseError(error);
    return { rows: (data ?? []) as SkillCatalogRow[], total: count ?? 0 };
  }

  /**
   * Targeted skill lookup, independent of the inventory page. Never hydrate
   * instruction bodies during discovery. Escaping removes PostgREST OR syntax
   * characters from user-provided terms, preserving the authorization filter.
   */
  async searchSkillCatalog(
    projectId: string,
    ownerUserId: string | null,
    searchText: string,
    categories: string[] = [],
    limit = 40,
  ): Promise<SkillCatalogRow[]> {
    const terms = (searchText.match(/[\p{L}\p{N}_-]+/gu) ?? [])
      .filter((term) => term.length >= 2)
      .slice(0, 6);
    if (!terms.length && searchText.trim()) return [];
    let request = this.supabase
      .createServiceRoleClient()
      .from('story_skills')
      .select(SKILL_CATALOG_FIELDS)
      .eq('domain', 'STORY')
      .eq('status', 'ACTIVE')
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .not(
        'name',
        'in',
        '("novelos-author-workflow","novelos-outline-workflow","novelos-chapter-continuity","novelos-review-actions","novelos-vietnamese-author-conversation")',
      );
    if (categories.length) request = request.in('category', categories);
    if (terms.length) {
      const conditions = terms.flatMap((term) => [
        `name.ilike.%${term}%`,
        `slug.ilike.%${term}%`,
        `description.ilike.%${term}%`,
      ]);
      request = request.or(conditions.join(','));
    }
    const { data, error } = await request
      .order('priority', { ascending: false })
      .order('id', { ascending: true })
      .limit(Math.max(1, Math.min(120, limit)));
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as SkillCatalogRow[];
  }

  /** Exact scoped probe: distinguishes invisible/inactive from missing skill registrations. */
  async inspectSkillAvailability(
    projectId: string,
    ownerUserId: string | null,
    slug: string,
  ) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_skills')
      .select('id,slug,status,category,resource_scope')
      .eq('domain', 'STORY')
      .eq('slug', slug)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .limit(30);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as Array<{
      id: string;
      slug: string;
      status: string;
      category: string;
      resource_scope: string;
    }>;
  }

  async usageForSkillIds(
    projectId: string,
    ids: string[],
  ): Promise<StoryResourceUsageRow[]> {
    if (!ids.length) return [];
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_resource_usage')
      .select(
        'artifact_type,artifact_id,resource_type,resource_id,resource_version,usage_json,review_outcome,reviewed_at,approved_at,created_at',
      )
      .eq('project_id', projectId)
      .eq('resource_type', 'SKILL')
      .in('resource_id', ids);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceUsageRow[];
  }

  /**
   * Count LOADED events per skill from story_resource_events.
   *
   * getStorySkill records a LOADED event on every read, so this is the
   * reliable usage signal. Artifact-attached usage rows (story_resource_usage)
   * are only created when a client declares usedResources in a proposal DTO,
   * which most clients never do — counting those rows alone leaves every
   * skill at 0. Only LOADED is counted (not RETRIEVED, which is mere
   * discovery, and not SELECTED, which getStorySkill records alongside
   * LOADED for the same read and would double-count it).
   */
  async loadEventCountsForSkillIds(
    projectId: string,
    ids: string[],
  ): Promise<Map<string, { loadCount: number; lastLoadedAt: string | null }>> {
    const counts = new Map<
      string,
      { loadCount: number; lastLoadedAt: string | null }
    >();
    if (!ids.length) return counts;
    const client = this.supabase.createServiceRoleClient();
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await client
        .from('story_resource_events')
        .select('resource_id,occurred_at')
        .eq('project_id', projectId)
        .eq('resource_type', 'SKILL')
        .eq('event_type', 'LOADED')
        .in('resource_id', ids)
        .order('id', { ascending: true })
        .range(offset, offset + 499);
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as Array<{
        resource_id: string;
        occurred_at: string;
      }>;
      for (const row of page) {
        const current = counts.get(row.resource_id) ?? {
          loadCount: 0,
          lastLoadedAt: null,
        };
        current.loadCount += 1;
        if (
          !current.lastLoadedAt ||
          Date.parse(row.occurred_at) > Date.parse(current.lastLoadedAt)
        )
          current.lastLoadedAt = row.occurred_at;
        counts.set(row.resource_id, current);
      }
      if (page.length < 500) break;
    }
    return counts;
  }

  async feedbackForSkillIds(
    projectId: string,
    ids: string[],
  ): Promise<StoryResourceFeedbackRow[]> {
    if (!ids.length) return [];
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_resource_feedback')
      .select('resource_type,resource_id,effect,reason_code,created_at')
      .eq('project_id', projectId)
      .eq('resource_type', 'SKILL')
      .in('resource_id', ids);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceFeedbackRow[];
  }

  async getSkill(
    projectId: string,
    skillId: string,
    ownerUserId: string | null = null,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const idPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
    const query = client
      .from('story_skills')
      .select(SKILL_DETAIL_FIELDS)
      .eq('domain', 'STORY')
      .or(storyResourceVisibilityFilter(projectId, ownerUserId));
    if (idPattern.test(skillId)) {
      const { data, error } = await query
        .eq('id', skillId)
        .eq('status', 'ACTIVE')
        .maybeSingle<SkillRow>();
      if (error) throw mapStoryDatabaseError(error);
      return data && !isGptPluginOnlySkillName(data.name) ? data : null;
    }
    const { data, error } = await query
      .eq('slug', skillId)
      .eq('status', 'ACTIVE')
      .order('version', { ascending: false })
      .limit(100)
      .returns<SkillRow[]>();
    if (error) throw mapStoryDatabaseError(error);
    return (
      (data ?? [])
        .filter((row) => !isGptPluginOnlySkillName(row.name))
        .sort(
          (left, right) =>
            storyResourceScopePriority(right.resource_scope) -
              storyResourceScopePriority(left.resource_scope) ||
            right.version - left.version,
        )[0] ?? null
    );
  }

  async recordSkillRead(input: SkillReadReceiptInput) {
    const { error } = await this.supabase
      .createServiceRoleClient()
      .from('author_mcp_skill_reads')
      .upsert(
        {
          project_id: input.projectId,
          user_id: input.userId,
          oauth_client_id: input.oauthClientId,
          chat_session_hash: input.chatSessionHash,
          skill_id: input.skillId,
          skill_version: input.skillVersion,
          read_at: new Date().toISOString(),
        },
        {
          onConflict:
            'project_id,user_id,oauth_client_id,chat_session_hash,skill_id,skill_version',
        },
      );
    if (error) throw mapStoryDatabaseError(error);
  }

  async listRecentSkillReads(
    input: Omit<SkillReadReceiptInput, 'skillId' | 'skillVersion'>,
  ) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('author_mcp_skill_reads')
      .select('skill_id,skill_version,read_at')
      .eq('project_id', input.projectId)
      .eq('user_id', input.userId)
      .eq('oauth_client_id', input.oauthClientId)
      .eq('chat_session_hash', input.chatSessionHash)
      .gte('read_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as Array<{
      skill_id: string;
      skill_version: number;
      read_at: string;
    }>;
  }

  async addNodeSkillProvenance(
    projectId: string,
    contentVersionId: string,
    rows: NodeSkillProvenance[],
  ) {
    if (!rows.length) return;
    const { error } = await this.supabase
      .createServiceRoleClient()
      .from('story_node_skill_provenance')
      .upsert(
        rows.map((row) => ({
          project_id: projectId,
          content_version_id: contentVersionId,
          node_stable_id: row.stableId,
          skill_id: row.skillId,
          skill_name: row.skillName,
          skill_version: row.skillVersion,
          skill_scope: row.skillScope,
          usage_stage: row.usageStage,
          usage_status: row.usageStatus,
          evidence_ref: row.evidenceRef,
          evidence_json: row.evidence ?? null,
          run_id: row.runId,
          used_at: row.usedAt,
        })),
        {
          onConflict:
            'content_version_id,node_stable_id,skill_id,usage_stage,usage_status,run_id',
        },
      );
    if (error) throw mapStoryDatabaseError(error);
  }

  async listIdeas(projectId: string) {
    const client = this.supabase.createServiceRoleClient();
    const rows: IdeaRow[] = [];
    for (let offset = 0; ; offset += 300) {
      const { data, error } = await client
        .from('story_ideas')
        .select(
          'id,source_key,sync_id,title,summary,content_md,status,creative_scope,priority,tags,characters,locations,arc_refs,theme_refs,source,origin,source_ref,metadata_json,updated_at',
        )
        .eq('project_id', projectId)
        .is('sync_deleted_at', null)
        .order('id', { ascending: true })
        .range(offset, offset + 299);
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as IdeaRow[];
      rows.push(...page);
      if (page.length < 300) break;
    }
    return rows;
  }

  /** SQL-narrowed creative idea search; never load the full idea catalog. */
  /** SQL-paginated canonical idea inventory; aliases never cross page boundaries. */
  async pageIdeaCatalog(
    projectId: string,
    options: {
      page?: number;
      pageSize?: number;
      statuses?: string[];
      categories?: string[];
      tags?: string[];
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    } = {},
  ) {
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 20));
    const sortColumns: Record<string, string> = {
      title: 'title',
      status: 'status',
      updatedAt: 'updated_at',
      priority: 'priority',
      usageCount: 'aggregate_usage_count',
      lastUsedAt: 'aggregate_last_used_at',
    };
    const column = sortColumns[options.sortBy ?? 'title'] ?? 'title';
    let request = this.supabase
      .createServiceRoleClient()
      .from('novelos_mcp_canonical_ideas')
      // Inventory responses must not hydrate long creative bodies.
      .select(
        'id,source_key,sync_id,title,summary,status,creative_scope,priority,tags,characters,locations,arc_refs,theme_refs,source,origin,source_ref,metadata_json,updated_at,canonical_id,aliases,resource_ids,aggregate_usage_count,aggregate_last_used_at',
        { count: 'exact' },
      )
      .eq('project_id', projectId);
    if (options.statuses?.length) {
      const statuses = options.statuses.filter((status) =>
        /^[A-Z_]+$/u.test(status),
      );
      if (statuses.length) {
        request = request.or(
          `status.in.(${statuses.join(',')}),author_status.in.(${statuses.join(',')})`,
        );
      }
    }
    if (options.categories?.length)
      request = request.in('resource_type', options.categories);
    if (options.tags?.length) request = request.overlaps('tags', options.tags);
    const from = (page - 1) * pageSize;
    const { data, error, count } = await request
      .order(column, { ascending: options.sortOrder !== 'desc' })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw mapStoryDatabaseError(error);
    return {
      rows: (data ?? []).map((row) => ({
        ...row,
        content_md: '', // not selected for inventory; getIdea loads this by exact ID
      })) as Array<
        IdeaRow & {
          canonical_id: string;
          aliases: string[];
          resource_ids: string[];
        }
      >,
      total: count ?? 0,
    };
  }

  async searchIdeaCatalog(
    projectId: string,
    searchText: string,
    tags: string[] = [],
    scopes: string[] = [],
    limit = 120,
  ): Promise<IdeaRow[]> {
    const terms = (searchText.match(/[\p{L}\p{N}_-]+/gu) ?? [])
      .filter((term) => term.length >= 2)
      .slice(0, 8);
    if (!terms.length && searchText.trim()) return [];
    let query = this.supabase
      .createServiceRoleClient()
      .from('story_ideas')
      .select(
        'id,source_key,sync_id,title,summary,content_md,status,creative_scope,priority,tags,characters,locations,arc_refs,theme_refs,source,origin,source_ref,metadata_json,updated_at',
      )
      .eq('project_id', projectId)
      .is('sync_deleted_at', null);
    if (tags.length) query = query.overlaps('tags', tags);
    if (scopes.length) query = query.in('creative_scope', scopes);
    if (terms.length) {
      query = query.or(
        terms
          .flatMap((term) => [
            `title.ilike.%${term}%`,
            `summary.ilike.%${term}%`,
            `content_md.ilike.%${term}%`,
            `source_key.ilike.%${term}%`,
          ])
          .join(','),
      );
    }
    const { data, error } = await query
      .order('updated_at', { ascending: false })
      .order('id', { ascending: true })
      .limit(Math.max(1, Math.min(120, limit)));
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as IdeaRow[];
  }

  async usageForIdeaIds(
    projectId: string,
    ids: string[],
  ): Promise<StoryResourceUsageRow[]> {
    if (!ids.length) return [];
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_resource_usage')
      .select(
        'artifact_type,artifact_id,resource_type,resource_id,resource_version,usage_json,review_outcome,reviewed_at,approved_at,created_at',
      )
      .eq('project_id', projectId)
      .eq('resource_type', 'IDEA')
      .in('resource_id', ids);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceUsageRow[];
  }

  async feedbackForIdeaIds(
    projectId: string,
    ids: string[],
  ): Promise<StoryResourceFeedbackRow[]> {
    if (!ids.length) return [];
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_resource_feedback')
      .select('resource_type,resource_id,effect,reason_code,created_at')
      .eq('project_id', projectId)
      .eq('resource_type', 'IDEA')
      .in('resource_id', ids);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceFeedbackRow[];
  }

  async getCanonicalIdeaGroup(projectId: string, canonicalId: string) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('novelos_mcp_canonical_ideas')
      .select('*')
      .eq('project_id', projectId)
      .eq('canonical_id', canonicalId)
      .maybeSingle<
        IdeaRow & {
          canonical_id: string;
          aliases: string[];
          resource_ids: string[];
        }
      >();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async getIdea(projectId: string, ideaId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_ideas')
      .select(
        'id,source_key,sync_id,title,summary,content_md,status,creative_scope,priority,tags,characters,locations,arc_refs,theme_refs,source,origin,source_ref,metadata_json,updated_at',
      )
      .eq('project_id', projectId)
      .is('sync_deleted_at', null)
      .eq('id', ideaId)
      .maybeSingle<IdeaRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async listMotifs(projectId: string, ownerUserId: string | null = null) {
    const client = this.supabase.createServiceRoleClient();
    const rows: MotifSummaryRow[] = [];
    for (let offset = 0; ; offset += 300) {
      const { data, error } = await client
        .from('story_motifs')
        .select(MOTIF_LIST_FIELDS)
        .is('sync_deleted_at', null)
        .or(storyResourceVisibilityFilter(projectId, ownerUserId))
        .order('id', { ascending: true })
        .range(offset, offset + 299);
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as MotifSummaryRow[];
      rows.push(...page);
      if (page.length < 300) break;
    }
    return rows;
  }

  async pageMotifCatalog(
    projectId: string,
    ownerUserId: string | null,
    options: {
      page?: number;
      pageSize?: number;
      statuses?: string[];
      categories?: string[];
      tags?: string[];
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    } = {},
  ) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('novelos_mcp_page_motifs', {
        p_project_id: projectId,
        p_owner_id: ownerUserId,
        p_page: options.page ?? 1,
        p_page_size: options.pageSize ?? 20,
        p_statuses: options.statuses?.length ? options.statuses : null,
        p_categories: options.categories?.length ? options.categories : null,
        p_tags: options.tags?.length ? options.tags : null,
        p_sort_by: options.sortBy ?? 'name',
        p_sort_order: options.sortOrder ?? 'asc',
      });
    if (error) throw mapStoryDatabaseError(error);
    const result = data as {
      rows?: Array<
        MotifSummaryRow & {
          canonical_id: string;
          resource_ids: string[];
          aliases: string[];
        }
      >;
      total?: number;
    } | null;
    return { rows: result?.rows ?? [], total: result?.total ?? 0 };
  }

  async usageForMotifIds(
    projectId: string,
    ids: string[],
  ): Promise<StoryResourceUsageRow[]> {
    if (!ids.length) return [];
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_resource_usage')
      .select(
        'artifact_type,artifact_id,resource_type,resource_id,resource_version,usage_json,review_outcome,reviewed_at,approved_at,created_at',
      )
      .eq('project_id', projectId)
      .eq('resource_type', 'MOTIF')
      .in('resource_id', ids);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceUsageRow[];
  }

  async feedbackForMotifIds(
    projectId: string,
    ids: string[],
  ): Promise<StoryResourceFeedbackRow[]> {
    if (!ids.length) return [];
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_resource_feedback')
      .select('resource_type,resource_id,effect,reason_code,created_at')
      .eq('project_id', projectId)
      .eq('resource_type', 'MOTIF')
      .in('resource_id', ids);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceFeedbackRow[];
  }

  async findMotifCanonicalCandidates(
    projectId: string,
    ownerUserId: string | null,
    reference: string,
  ): Promise<MotifSummaryRow[]> {
    let request = this.supabase
      .createServiceRoleClient()
      .from('story_motifs')
      .select(MOTIF_LIST_FIELDS)
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId));
    if (/^MOTIF-[0-9]+$/iu.test(reference)) {
      request = request.or(
        `source_key.ilike.%${reference}%,source_ref.ilike.%${reference}%`,
      );
    } else {
      request = request.eq('source_key', reference);
    }
    const { data, error } = await request
      .order('updated_at', { ascending: false })
      .limit(100);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as MotifSummaryRow[];
  }

  async getMotif(
    projectId: string,
    motifId: string,
    ownerUserId: string | null = null,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_motifs')
      .select(MOTIF_FIELDS)
      .eq('id', motifId)
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .maybeSingle<MotifRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async seedDefaultProjectStyleProfiles(projectId: string): Promise<void> {
    const presets = [
      {
        sourceKey: 'builtin-style-profile:epic-mythic',
        name: 'Hào hùng – kỳ vĩ',
        summary:
          'Văn phong giàu tầm vóc, khát vọng và những bước ngoặt lớn; quy mô luôn có căn cứ và được tích lũy bằng nhân quả.',
        tags: ['STYLE_PROFILE', 'EPIC', 'MYTHIC', 'DEFAULT'],
        instructionMd: [
          '# Hào hùng – kỳ vĩ',
          '',
          'Giữ lời hứa thẩm mỹ: đưa người đọc cảm nhận tầm vóc của thế giới và sự trưởng thành vượt khỏi giới hạn ban đầu.',
          '',
          '## Cách viết',
          '- Dùng hình ảnh giàu sức gợi nhưng có trọng tâm; chỉ nâng giọng khi sự kiện, lựa chọn hoặc nhận thức thực sự xứng đáng.',
          '- Co giãn nhịp câu giữa khoảnh khắc tĩnh, chiêm nghiệm và biến cố lớn; không liên tục hô khẩu hiệu.',
          '- Để quy mô hiện ra qua hành động, hệ quả, không gian và phản ứng cụ thể thay vì chồng danh từ hoành tráng.',
          '- Gieo biểu tượng và lời hứa dài hạn có chủ đích; trả chúng khi nhân quả đã đủ chín.',
          '- Nhân vật giữ lý tưởng riêng và phải trả giá cho trách nhiệm của mình.',
          '',
          '## Tránh',
          '- Phóng đại mọi cảnh, biến mọi cuộc đối thoại thành diễn thuyết.',
          '- Dùng tầm vóc thay cho cảm xúc hoặc logic.',
          '- Trao chiến thắng lớn mà thiếu nền chuẩn bị và tích lũy.',
          '',
          '## Nhịp và sắc thái',
          '- Hài hước ít đến vừa, đặt đúng lúc để con người hiện lên giữa quy mô lớn.',
          '- Cao trào phải có độ nén và dư âm; cảnh nhỏ vẫn được phép gần gũi, đời thường.',
          '',
          'Profile này điều chỉnh cách biểu đạt, không cho phép thay đổi canon, sự kiện hay kết quả cảnh.',
        ].join('\n'),
      },
      {
        sourceKey: 'builtin-style-profile:satisfying-progression',
        name: 'Sảng khoái – tiến cảnh',
        summary:
          'Nhịp tích lũy – dồn nén – bùng nổ – payoff rõ ràng; chiến thắng xứng đáng, có chuẩn bị và có cái giá.',
        tags: ['STYLE_PROFILE', 'PROGRESSION', 'PAYOFF', 'DEFAULT'],
        instructionMd: [
          '# Sảng khoái – tiến cảnh',
          '',
          'Giữ lời hứa độc giả: mỗi lần tích lũy mở ra năng lực, vị thế hoặc lựa chọn mới; thành quả phải xứng đáng.',
          '',
          '## Cách viết',
          '- Tổ chức nhịp setup cụ thể → dồn áp lực → lựa chọn → payoff → dư âm.',
          '- Làm rõ động tác, tương quan lực lượng và kết quả; tăng tốc ở khoảnh khắc bùng nổ, không kéo dài giải thích.',
          '- Dùng phản ứng của người chứng kiến để làm nổi bật thay đổi vị thế nhưng không lạm dụng lời tán tụng.',
          '- Cho thực lực được nhận ra qua hành động và phản ứng đáng tin.',
          '- Phần thưởng đáp ứng lời hứa đã gieo, đồng thời mở ra vấn đề hoặc mục tiêu kế tiếp.',
          '',
          '## Tránh',
          '- Lặp công thức vả mặt; làm đối thủ ngu đi để nhân vật chính thắng.',
          '- Tăng cấp chỉ bằng con số; bỏ qua tích lũy hoặc hệ quả.',
          '- Cho nhân vật thắng miễn phí, trả thù hoặc nhận cơ duyên không có cái giá.',
          '',
          '## Nhịp và sắc thái',
          '- Đối thoại sắc, có thể dùng tương phản địa vị; hài hước vừa phải và không biến mọi đối thủ thành trò hề.',
          '- Giữ đối thủ đủ năng lực để chiến thắng trở nên đáng giá.',
          '',
          'Profile này điều chỉnh cách biểu đạt, không cho phép thay đổi canon, sự kiện hay kết quả cảnh.',
        ].join('\n'),
      },
      {
        sourceKey: 'builtin-style-profile:strategic-intrigue',
        name: 'Mưu lược – quyền biến',
        summary:
          'Thế cờ nhiều phía, động cơ và thông tin không đồng đều; nước đi có chuẩn bị, rủi ro và đường phản chế.',
        tags: ['STYLE_PROFILE', 'STRATEGY', 'INTRIGUE', 'DEFAULT'],
        instructionMd: [
          '# Mưu lược – quyền biến',
          '',
          'Cuốn người đọc bằng các mục tiêu va chạm, thông tin không đồng đều và nước cờ khiến thế cục đổi khác.',
          '',
          '## Cách viết',
          '- Mỗi phe có mục tiêu, nguồn lực, giới hạn và quyền hành động độc lập.',
          '- Đối thoại có tầng nghĩa nhưng vẫn tự nhiên; tiết lộ theo đúng giới hạn hiểu biết của điểm nhìn.',
          '- Mưu kế phải có chuẩn bị, đánh đổi, rủi ro và khả năng bị phản chế.',
          '- Miêu tả hành động nhỏ, lựa chọn hoặc thay đổi thái độ có ý nghĩa chiến lược.',
          '- Để người đọc lần theo manh mối; twist lớn cần dấu vết nhìn lại được.',
          '',
          '## Tránh',
          '- Nhân vật nói chuyện như đang thuyết minh kế hoạch.',
          '- Mưu sâu vô hạn, biết tuốt hoặc đoán đúng mọi thứ.',
          '- Giấu luật đến mức độc giả không thể suy luận.',
          '- Biến mọi phe thành quân cờ chỉ tồn tại để phục vụ nhân vật chính.',
          '',
          '## Nhịp và sắc thái',
          '- Ưu tiên châm biếm khô, đối đáp và tính cách hơn trò đùa chen ngang.',
          '- Khi thế cờ thay đổi, cho thấy hậu quả thực tế đối với quyền lực và quan hệ.',
          '',
          'Profile này điều chỉnh cách biểu đạt, không cho phép thay đổi canon, sự kiện hay kết quả cảnh.',
        ].join('\n'),
      },
      {
        sourceKey: 'builtin-style-profile:warm-ensemble',
        name: 'Nhân tình – đồng hành',
        summary:
          'Thế giới ấm và có đời sống; tình nghĩa, sư đồ, đồng môn, sinh hoạt, tiếng cười và lựa chọn bảo vệ nhau.',
        tags: ['STYLE_PROFILE', 'WARM', 'ENSEMBLE', 'DEFAULT'],
        instructionMd: [
          '# Nhân tình – đồng hành',
          '',
          'Khiến độc giả muốn ở lại với thế giới và con người trong đó: tình nghĩa và đời sống cộng đồng có giá trị thật.',
          '',
          '## Cách viết',
          '- Phát triển quan hệ bằng việc nhỏ lẫn biến cố lớn; để thói quen và lịch sử chung thấm vào lời thoại.',
          '- Nhân vật phụ có đời sống, công việc, mục tiêu và mối bận tâm ngoài nhân vật chính.',
          '- Dùng chi tiết sinh hoạt, quan sát tinh tế và khoảng lặng như một phần diễn biến.',
          '- Hài hước xuất phát từ tính cách, hoàn cảnh và mức độ thân thuộc giữa nhân vật.',
          '- Bất đồng có thể tồn tại mà không tùy tiện xóa bỏ tình nghĩa; lựa chọn bảo vệ nhau phải có giá trị.',
          '',
          '## Tránh',
          '- Quá dễ dãi với xung đột; biến mọi nhân vật phụ thành người đáng yêu làm nền.',
          '- Biến mọi cảnh thành tấu hài hoặc phá hỏng cảnh đau buồn/nguy hiểm.',
          '- Né tránh cái giá cần thiết chỉ để giữ không khí vui vẻ.',
          '',
          '## Nhịp và sắc thái',
          '- Hài hước vừa đến nhiều tùy cảnh; ưu tiên đối thoại có nhịp và cá tính riêng.',
          '- Niềm vui nhỏ có thể là payoff lớn khi đã được vun đắp; khoảng lặng không phải phần thừa.',
          '',
          'Profile này điều chỉnh cách biểu đạt, không cho phép thay đổi canon, sự kiện hay kết quả cảnh.',
        ].join('\n'),
      },
      {
        sourceKey: 'builtin-style-profile:dark-survival',
        name: 'U huyền – sinh tồn',
        summary:
          'Bí ẩn và hiểm nguy có quy luật; tài nguyên hữu hạn, lựa chọn đạo đức để lại dư chấn.',
        tags: ['STYLE_PROFILE', 'DARK', 'SURVIVAL', 'DEFAULT'],
        instructionMd: [
          '# U huyền – sinh tồn',
          '',
          'Tạo sức hút bằng bí ẩn, hiểm nguy, khan hiếm và cái giá của tồn tại.',
          '',
          '## Cách viết',
          '- Nguy cơ phải có quy luật, dấu hiệu và giới hạn; độ căng tăng bằng chi tiết cụ thể.',
          '- Dùng cảm giác thân thể và không gian có chọn lọc; tiết chế nhưng câu văn luôn sáng nghĩa.',
          '- Mở bí mật theo tầng; manh mối mới phải giúp người đọc hiểu lại dấu vết cũ chứ không đánh tráo thông tin.',
          '- Tài nguyên, sức lực và lòng tin hữu hạn; lựa chọn đạo đức để lại dư chấn.',
          '- Cho quan hệ bộc lộ qua cách nhân vật đối diện hiểm nguy và chia sẻ tổn thất.',
          '',
          '## Tránh',
          '- Đồng nhất u tối với tàn nhẫn liên tục; gây sốc chỉ để gây sốc.',
          '- Giấu thông tin đến mức độc giả không thể suy luận.',
          '- Cho nhân vật sống sót không có nguyên nhân hoặc tổn thất.',
          '- Bỏ hết khoảng nghỉ khiến nhịp truyện đơn điệu.',
          '',
          '## Nhịp và sắc thái',
          '- Hài hước ít; nếu có, dùng như cơ chế tự vệ hoặc khoảnh khắc nhân tính.',
          '- Giữ các khoảng thở để hiểm nguy và mất mát có trọng lượng.',
          '',
          'Profile này điều chỉnh cách biểu đạt, không cho phép thay đổi canon, sự kiện hay kết quả cảnh.',
        ].join('\n'),
      },
    ] as const;
    const client = this.supabase.createServiceRoleClient();
    const sourceKeys = presets.map((preset) => preset.sourceKey);
    const { data: existing, error: lookupError } = await client
      .from('story_styles')
      .select('source_key')
      .eq('project_id', projectId)
      .in('source_key', sourceKeys);
    if (lookupError) throw mapStoryDatabaseError(lookupError);
    const existingKeys = new Set((existing ?? []).map((row) => row.source_key));
    const missingPresets = presets.filter(
      (preset) => !existingKeys.has(preset.sourceKey),
    );
    if (!missingPresets.length) return;

    const { error } = await client.from('story_styles').upsert(
      missingPresets.map((preset) => ({
        project_id: projectId,
        source_key: preset.sourceKey,
        name: preset.name,
        summary: preset.summary,
        instruction_md: preset.instructionMd,
        resource_kind: 'STYLE_PROFILE',
        status: 'ACTIVE',
        tags: preset.tags,
        applicable_contexts: [
          'OUTLINE',
          'SCENE',
          'PROSE',
          'DIALOGUE',
          'CRITIQUE',
          'REVISION',
        ],
        avoid_contexts: ['AUTOMATIC_APPLICATION'],
        priority: 0,
        metadata_json: {
          referenceOnly: true,
          activeForProject: false,
          builtInPreset: true,
        },
      })),
      { onConflict: 'project_id,source_key', ignoreDuplicates: true },
    );
    if (error) throw mapStoryDatabaseError(error);
  }

  async createProjectStyle(
    projectId: string,
    input: {
      name: string;
      summary: string;
      instructionMd: string;
      tags: string[];
    },
  ) {
    const sourceKey =
      'author-style:' + input.name.trim().toLocaleLowerCase('vi');
    const client = this.supabase.createServiceRoleClient();
    // Same name = same row. Never let a create silently overwrite (and
    // deselect) the active voice; edits to it go through review.
    const { data: existing, error: lookupError } = await client
      .from('story_styles')
      .select('id,metadata_json')
      .eq('project_id', projectId)
      .eq('source_key', sourceKey)
      .maybeSingle<{
        id: string;
        metadata_json: Record<string, unknown> | null;
      }>();
    if (lookupError) throw mapStoryDatabaseError(lookupError);
    if (existing?.metadata_json?.activeForProject === true) {
      throw new ConflictException({
        code: 'ACTIVE_PROJECT_STYLE_EXISTS',
        message:
          'A Style Profile with this name is the active project voice. Use proposeProjectStyleUpdate to change it, or choose a different name.',
        details: { styleId: existing.id },
      });
    }
    const { data, error } = await client
      .from('story_styles')
      .upsert(
        {
          // PROJECT scope is derived by the database from project_id alone.
          // owner_user_id must be null and resource_scope is a generated column.
          project_id: projectId,
          source_key: sourceKey,
          name: input.name.trim(),
          summary: input.summary.trim(),
          instruction_md: input.instructionMd,
          resource_kind: 'STYLE_PROFILE',
          status: 'ACTIVE',
          tags: input.tags,
          applicable_contexts: [],
          avoid_contexts: ['AUTOMATIC_APPLICATION'],
          metadata_json: { referenceOnly: true, activeForProject: false },
        },
        { onConflict: 'project_id,source_key' },
      )
      .select(STYLE_FIELDS)
      .single<StyleRow>();
    if (error) throw mapStoryDatabaseError(error);
    const reloaded = await this.getStyle(projectId, data.id);
    if (!reloaded) throw new Error('Saved project style could not be reloaded');
    return reloaded;
  }

  /**
   * Save an author-approved prose sample for one scene type. Samples are
   * SCENE_DESCRIPTION craft references (never the primary voice) and must stay
   * retrievable, so they do not carry AUTOMATIC_APPLICATION in avoid_contexts.
   * Taxonomy is derived by the classify_story_resource_taxonomy trigger.
   */
  async createProjectSceneSample(
    projectId: string,
    input: {
      name: string;
      summary: string;
      bodyMd: string;
      sceneType: string;
      searchTerms: string[];
      facets: string[];
      useWhen: string[];
      tags: string[];
    },
  ) {
    const name = input.name.trim();
    const sceneType = input.sceneType.trim();
    const sourceKey = 'author-sample:' + name.toLocaleLowerCase('vi');
    const unique = (values: string[]) => [
      ...new Set(values.map((value) => value.trim()).filter(Boolean)),
    ];
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_styles')
      .upsert(
        {
          project_id: projectId,
          source_key: sourceKey,
          name,
          summary: input.summary.trim(),
          instruction_md: input.bodyMd,
          resource_kind: 'SCENE_DESCRIPTION',
          status: 'ACTIVE',
          tags: unique([...input.tags, sceneType, ...input.facets]),
          applicable_contexts: unique(input.useWhen),
          avoid_contexts: [],
          index_terms: unique([...input.searchTerms, sceneType]),
          facet_keys: unique(input.facets),
          metadata_json: {
            referenceOnly: true,
            activeForProject: false,
            authorSample: true,
            sceneType,
          },
        },
        { onConflict: 'project_id,source_key' },
      )
      .select(STYLE_FIELDS)
      .single<StyleRow>();
    if (error) throw mapStoryDatabaseError(error);
    const reloaded = await this.getStyle(projectId, data.id);
    if (!reloaded) throw new Error('Saved scene sample could not be reloaded');
    return reloaded;
  }

  async createStyleProfileReview(params: {
    projectId: string;
    styleId: string;
    authorId: string;
    proposal: {
      name: string;
      summary: string;
      instructionMd: string;
      tags: string[];
    };
  }) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('create_project_style_review', {
        p_project_id: params.projectId,
        p_style_id: params.styleId,
        p_author_id: params.authorId,
        p_proposal: params.proposal,
      });
    if (error) throw mapStoryDatabaseError(error);
    return data as {
      id: string;
      review_type: string;
      status: string;
      title: string;
      summary: string | null;
      base_target_revision: number;
    };
  }

  async selectProjectStyle(projectId: string, styleId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.rpc('select_project_story_style', {
      p_project_id: projectId,
      p_style_id: styleId,
    });
    if (error) {
      if (error.code === 'P0002') throw new Error('PROJECT_STYLE_NOT_FOUND');
      throw mapStoryDatabaseError(error);
    }
    const selected = await this.getStyle(projectId, styleId);
    if (!selected || selected.metadata_json?.activeForProject !== true) {
      throw new Error('PROJECT_STYLE_SELECTION_NOT_VERIFIED');
    }
    return selected;
  }

  async listStyles(projectId: string, ownerUserId: string | null = null) {
    const client = this.supabase.createServiceRoleClient();
    const rows: StyleRow[] = [];
    for (let offset = 0; ; offset += 300) {
      const { data, error } = await client
        .from('story_styles')
        .select(STYLE_FIELDS)
        .is('sync_deleted_at', null)
        .or(storyResourceVisibilityFilter(projectId, ownerUserId))
        .order('id', { ascending: true })
        .range(offset, offset + 299);
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as StyleRow[];
      rows.push(...page);
      if (page.length < 300) break;
    }
    return rows;
  }

  async getStyle(
    projectId: string,
    styleId: string,
    ownerUserId: string | null = null,
  ) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_styles')
      .select(STYLE_FIELDS)
      .eq('id', styleId)
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .maybeSingle<StyleRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async addUsage(
    projectId: string,
    artifactType: 'DOCUMENT_VERSION' | 'ENTITY_VERSION' | 'IDEA',
    artifactId: string,
    resources: Array<{
      type: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE';
      id: string;
      version?: number;
      usage?: Record<string, unknown>;
    }>,
  ): Promise<void> {
    if (!resources.length) return;
    const client = this.supabase.createServiceRoleClient();
    const rows = resources.map((resource) => ({
      project_id: projectId,
      artifact_type: artifactType,
      artifact_id: artifactId,
      resource_type: resource.type,
      resource_id: resource.id,
      resource_version: resource.version ?? null,
      usage_json: resource.usage ?? {},
    }));
    const { error } = await client.from('story_resource_usage').upsert(rows, {
      onConflict: 'artifact_type,artifact_id,resource_type,resource_id',
    });
    if (error) throw mapStoryDatabaseError(error);
  }

  async listUsageForArtifact(
    artifactType: 'DOCUMENT_VERSION' | 'ENTITY_VERSION' | 'IDEA',
    artifactId: string,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_resource_usage')
      .select(
        'resource_type,resource_id,resource_version,usage_json,approved_at',
      )
      .eq('artifact_type', artifactType)
      .eq('artifact_id', artifactId);
    if (error) throw mapStoryDatabaseError(error);
    return data ?? [];
  }

  async listUsage(
    projectId: string,
    resourceType?: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE',
  ): Promise<StoryResourceUsageRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const rows: StoryResourceUsageRow[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = client
        .from('story_resource_usage')
        .select(
          'artifact_type,artifact_id,resource_type,resource_id,resource_version,usage_json,review_outcome,reviewed_at,approved_at,created_at',
        )
        .eq('project_id', projectId);
      if (resourceType) query = query.eq('resource_type', resourceType);
      const { data, error } = await query
        .order('id', { ascending: true })
        .range(offset, offset + 499);
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as StoryResourceUsageRow[];
      rows.push(...page);
      if (page.length < 500) break;
    }
    return rows;
  }

  async listFeedback(
    projectId: string,
    resourceType?: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE',
  ): Promise<StoryResourceFeedbackRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const rows: StoryResourceFeedbackRow[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = client
        .from('story_resource_feedback')
        .select('resource_type,resource_id,effect,reason_code,created_at')
        .eq('project_id', projectId);
      if (resourceType) query = query.eq('resource_type', resourceType);
      const { data, error } = await query
        .order('id', { ascending: true })
        .range(offset, offset + 499);
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as StoryResourceFeedbackRow[];
      rows.push(...page);
      if (page.length < 500) break;
    }
    return rows;
  }

  async recordEvents(
    projectId: string,
    eventType: StoryResourceEventType,
    resources: Array<{
      type: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE';
      id: string;
      version?: number | null;
    }>,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    if (!resources.length) return;
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.from('story_resource_events').insert(
      resources.map((resource) => ({
        project_id: projectId,
        resource_type: resource.type,
        resource_id: resource.id,
        resource_version: resource.version ?? null,
        event_type: eventType,
        metadata_json: metadata,
      })),
    );
    if (error) throw mapStoryDatabaseError(error);
  }
}
