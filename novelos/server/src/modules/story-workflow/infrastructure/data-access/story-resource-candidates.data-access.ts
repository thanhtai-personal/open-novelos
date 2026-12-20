import { Injectable } from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';
import { storyResourceVisibilityFilter } from '@server/root/modules/story-workflow/story-resource-scope.util';
import type {
  IdeaRow,
  MotifRow,
  SkillCatalogRow,
  StoryResourceFeedbackRow,
  StoryResourceUsageRow,
  StyleRow,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';

export type StoryResourceCandidateFilter = {
  taxonomyKeys?: string[];
  indexTerms?: string[];
  facetKeys?: string[];
  categories?: string[];
  limit?: number;
};
export type StoryResourceIndexFields = {
  taxonomy_key: string;
  taxonomy_ancestors: string[];
  index_terms: string[];
  facet_keys: string[];
};
export type IndexedSkillCatalogRow = SkillCatalogRow & StoryResourceIndexFields;
export type IndexedIdeaRow = Omit<IdeaRow, 'content_md'> &
  StoryResourceIndexFields;
export type IndexedMotifRow = Omit<MotifRow, 'description_md'> &
  StoryResourceIndexFields;
export type IndexedStyleRow = Omit<StyleRow, 'instruction_md'> &
  StoryResourceIndexFields;

const MAX_CANDIDATE_POOL = 120;
const MOTIF_CANDIDATE_FIELDS =
  'id,project_id,owner_user_id,resource_scope,source_key,sync_id,name,summary,category,status,tags,applicable_contexts,avoid_contexts,compatible_motifs,conflicting_motifs,repetition_family,usage_count,last_used_at,overuse_warning_threshold,source_ref,taxonomy_key,taxonomy_ancestors,index_terms,facet_keys,updated_at';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

@Injectable()
export class StoryResourceCandidatesDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async skills(
    projectId: string,
    filter: StoryResourceCandidateFilter,
  ): Promise<IndexedSkillCatalogRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const ownerUserId = await this.projectOwnerUserId(client, projectId);
    let query = client
      .from('story_skills')
      .select(
        'id,project_id,owner_user_id,resource_scope,slug,name,description,domain,category,status,version,retrieval_json,tags,priority,source_ref,source_hash,created_by_type,promotion_status,taxonomy_key,taxonomy_ancestors,index_terms,facet_keys,updated_at',
      )
      .eq('domain', 'STORY')
      .eq('status', 'ACTIVE')
      .or(storyResourceVisibilityFilter(projectId, ownerUserId));
    query = this.applyIndexFilter(query, filter);
    const { data, error } = await query
      .order('priority', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(this.limit(filter));
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as IndexedSkillCatalogRow[];
  }

  async ideas(
    projectId: string,
    filter: StoryResourceCandidateFilter,
  ): Promise<IndexedIdeaRow[]> {
    const client = this.supabase.createServiceRoleClient();
    let query = client
      .from('story_ideas')
      .select(
        'id,source_key,sync_id,title,summary,status,creative_scope,priority,tags,characters,locations,arc_refs,theme_refs,source,origin,source_ref,metadata_json,taxonomy_key,taxonomy_ancestors,index_terms,facet_keys,updated_at',
      )
      .eq('project_id', projectId)
      .is('sync_deleted_at', null);
    query = this.applyIndexFilter(query, filter);
    const { data, error } = await query
      .order('updated_at', { ascending: false })
      .limit(this.limit(filter));
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as IndexedIdeaRow[];
  }

  async motifs(
    projectId: string,
    filter: StoryResourceCandidateFilter,
  ): Promise<IndexedMotifRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const ownerUserId = await this.projectOwnerUserId(client, projectId);
    let query = client
      .from('story_motifs')
      .select(MOTIF_CANDIDATE_FIELDS)
      .eq('status', 'ACTIVE')
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId));
    if (filter.categories?.length)
      query = query.in('category', filter.categories);
    query = this.applyIndexFilter(query, filter);
    const { data, error } = await query
      .order('last_used_at', { ascending: true, nullsFirst: true })
      .order('updated_at', { ascending: false })
      .limit(this.limit(filter));
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as IndexedMotifRow[];
  }

  async styles(
    projectId: string,
    filter: StoryResourceCandidateFilter,
  ): Promise<IndexedStyleRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const ownerUserId = await this.projectOwnerUserId(client, projectId);
    let query = client
      .from('story_styles')
      .select(
        'id,project_id,owner_user_id,resource_scope,source_key,sync_id,name,summary,resource_kind,status,tags,genre_refs,applicable_contexts,avoid_contexts,priority,source_ref,taxonomy_key,taxonomy_ancestors,index_terms,facet_keys,updated_at',
      )
      .eq('status', 'ACTIVE')
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      // Explicit-reference styles must not join automatic writing suggestions.
      .not('avoid_contexts', 'cs', '{AUTOMATIC_APPLICATION}');
    query = this.applyIndexFilter(query, filter);
    const { data, error } = await query
      .order('priority', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(this.limit(filter));
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as IndexedStyleRow[];
  }

  async motifsByReferences(
    projectId: string,
    references: string[],
  ): Promise<IndexedMotifRow[]> {
    const normalized = Array.from(
      new Set(references.map((value) => value.trim()).filter(Boolean)),
    ).slice(0, 30);
    if (!normalized.length) return [];

    const client = this.supabase.createServiceRoleClient();
    const ownerUserId = await this.projectOwnerUserId(client, projectId);
    const rows = new Map<string, IndexedMotifRow>();

    const bySource = await client
      .from('story_motifs')
      .select(MOTIF_CANDIDATE_FIELDS)
      .eq('status', 'ACTIVE')
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .in('source_key', normalized)
      .limit(30);
    if (bySource.error) throw mapStoryDatabaseError(bySource.error);
    for (const row of (bySource.data ?? []) as IndexedMotifRow[]) {
      rows.set(row.id, row);
    }

    const ids = normalized.filter((value) => UUID_PATTERN.test(value));
    if (ids.length) {
      const byId = await client
        .from('story_motifs')
        .select(MOTIF_CANDIDATE_FIELDS)
        .eq('status', 'ACTIVE')
        .is('sync_deleted_at', null)
        .or(storyResourceVisibilityFilter(projectId, ownerUserId))
        .in('id', ids)
        .limit(30);
      if (byId.error) throw mapStoryDatabaseError(byId.error);
      for (const row of (byId.data ?? []) as IndexedMotifRow[]) {
        rows.set(row.id, row);
      }
    }

    return Array.from(rows.values());
  }

  async getMotif(projectId: string, motifId: string) {
    const client = this.supabase.createServiceRoleClient();
    const ownerUserId = await this.projectOwnerUserId(client, projectId);
    const { data, error } = await client
      .from('story_motifs')
      .select(
        'id,project_id,owner_user_id,resource_scope,source_key,sync_id,name,summary,description_md,category,status,tags,applicable_contexts,avoid_contexts,compatible_motifs,conflicting_motifs,repetition_family,usage_count,last_used_at,overuse_warning_threshold,source_ref,updated_at',
      )
      .eq('id', motifId)
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .maybeSingle<MotifRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async getStyle(projectId: string, styleId: string) {
    const client = this.supabase.createServiceRoleClient();
    const ownerUserId = await this.projectOwnerUserId(client, projectId);
    const { data, error } = await client
      .from('story_styles')
      .select(
        'id,project_id,owner_user_id,resource_scope,source_key,sync_id,name,summary,instruction_md,resource_kind,status,tags,genre_refs,applicable_contexts,avoid_contexts,priority,source_ref,updated_at',
      )
      .eq('id', styleId)
      .is('sync_deleted_at', null)
      .or(storyResourceVisibilityFilter(projectId, ownerUserId))
      .maybeSingle<StyleRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async usageForResources(
    projectId: string,
    resourceType: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE',
    resourceIds: string[],
  ): Promise<StoryResourceUsageRow[]> {
    if (!resourceIds.length) return [];
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_resource_usage')
      .select(
        'artifact_type,artifact_id,resource_type,resource_id,resource_version,usage_json,review_outcome,reviewed_at,approved_at,created_at',
      )
      .eq('project_id', projectId)
      .eq('resource_type', resourceType)
      .in('resource_id', resourceIds);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceUsageRow[];
  }

  async feedbackForResources(
    projectId: string,
    resourceType: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE',
    resourceIds: string[],
  ): Promise<StoryResourceFeedbackRow[]> {
    if (!resourceIds.length) return [];
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_resource_feedback')
      .select('resource_type,resource_id,effect,reason_code,created_at')
      .eq('project_id', projectId)
      .eq('resource_type', resourceType)
      .in('resource_id', resourceIds);
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as StoryResourceFeedbackRow[];
  }

  private async projectOwnerUserId(
    client: ReturnType<SupabaseService['createServiceRoleClient']>,
    projectId: string,
  ): Promise<string | null> {
    try {
      return (await this.authRepository.getProjectOwner(projectId))?.owner_user_id ?? null;
    } catch (error) {
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  private applyIndexFilter<
    T extends { overlaps(column: string, values: readonly unknown[]): T },
  >(query: T, filter: StoryResourceCandidateFilter): T {
    if (filter.taxonomyKeys?.length)
      return query.overlaps('taxonomy_ancestors', filter.taxonomyKeys);
    if (filter.facetKeys?.length)
      return query.overlaps('facet_keys', filter.facetKeys);
    if (filter.indexTerms?.length)
      return query.overlaps('index_terms', filter.indexTerms);
    return query;
  }

  private limit(filter: StoryResourceCandidateFilter): number {
    return Math.max(12, Math.min(MAX_CANDIDATE_POOL, filter.limit ?? 80));
  }
}
