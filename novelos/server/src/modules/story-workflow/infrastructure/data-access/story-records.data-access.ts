import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { selectChapterContentSource } from '@server/root/modules/story-workflow/chapter-content-source.policy';
import { chapterEditorCandidates } from '@server/root/modules/story-workflow/chapter-editor-selection.policy';
import {
  mapStoryDatabaseError,
  storyError,
} from '@server/root/modules/story-workflow/story-error.util';
import { storyChapterNumber } from '@server/root/modules/story-workflow/story-content-visibility.util';

export const OUTLINE_REFINEMENT_CHILD_LIMIT = 200;

export type DocumentRow = {
  id: string;
  sync_revision: number;
  approved_revision: number;
  document_type: string;
  slug: string;
  title: string;
  current_active_version_id: string | null;
  current_author_view_version_id?: string | null;
  current_approved_version_id: string | null;
  current_raw_version_id?: string | null;
  current_edit_version_id?: string | null;
  current_public_version_id?: string | null;
  metadata_json: Record<string, unknown> | null;
};

export function documentProposalOwnerRevision(
  document: DocumentRow,
  selectedVersionId?: string,
): number {
  return document.document_type === 'CHAPTER' &&
    document.current_approved_version_id &&
    (!selectedVersionId ||
      selectedVersionId === document.current_approved_version_id)
    ? document.approved_revision
    : document.sync_revision;
}

export type DocumentVersionRow = {
  id: string;
  document_id: string;
  version_number: number;
  version_kind: string;
  status: string;
  content_md: string;
  content_json: Record<string, unknown> | null;
  base_version_id: string | null;
  knowledge_version: number;
  created_by_type: string;
  created_by_id: string;
  change_summary: string | null;
  created_at: string;
  updated_at?: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
};

type ChapterVersionSummaryRow = Pick<
  DocumentVersionRow,
  | 'id'
  | 'document_id'
  | 'version_kind'
  | 'status'
  | 'version_number'
  | 'created_by_type'
>;

type EntityRow = {
  id: string;
  sync_revision: number;
  entity_type: string;
  canonical_name: string;
  slug: string;
  active_version_id: string | null;
  metadata_json: Record<string, unknown> | null;
};

type EntityVersionRow = {
  id: string;
  entity_id: string;
  version_number: number;
  status: string;
  data_json: Record<string, unknown>;
  content_md: string;
  base_version_id: string | null;
  knowledge_version: number;
  created_by_type: string;
  created_by_id: string;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
};

export type OutlineRefinementCandidate = {
  outlineId: string;
  versionId: string;
  status: 'APPROVED';
  reviewId: string | null;
  contentJson: Record<string, unknown> | null;
};

export type OutlineRefinementEdge = {
  id: string;
  review_id: string;
  parent_document_id: string;
  parent_version_id: string;
  parent_stable_id: string;
  child_document_id: string;
  child_version_id: string;
  child_stable_id: string;
  parent_resolution_level: number;
  child_resolution_level: number;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'STALE' | 'REJECTED' | 'SUPERSEDED';
  title: string;
  summary: string | null;
  outlineUnit: Record<string, unknown> | null;
  reviewStatus: string | null;
  outlineSlug: string | null;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

// Mirrors the title fallback of public.novelos_timeline_chapter_number.
function titleChapterNumber(title: string | null): number | null {
  const match = /(?:chapter|chuong|chương)[-_\s]*(\d{1,7})/iu.exec(title ?? '');
  const value = match ? Number.parseInt(match[1], 10) : NaN;
  return Number.isInteger(value) && value > 0 ? value : null;
}

@Injectable()
export class StoryRecordsDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async reconcileChapterGraphFromDraft(
    projectId: string,
    targetChapter: number,
    requireDraft = false,
  ): Promise<void> {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.rpc(
      requireDraft
        ? 'reconcile_ai_author_chapter_graph_from_draft'
        : 'reconcile_ai_chapter_graph_from_draft',
      {
        p_project_id: projectId,
        p_target_chapter: targetChapter,
      },
    );
    if (error) throw mapStoryDatabaseError(error);
  }

  async findChapterOwners(
    projectId: string,
    chapterNumber: number,
  ): Promise<Array<{ id: string; slug: string }>> {
    const client = this.supabase.createServiceRoleClient();
    const matches: Array<{ id: string; slug: string }> = [];
    for (let offset = 0; ; offset += 500) {
      const result = await client
        .from('story_documents')
        .select('id,slug,title,metadata_json')
        .eq('project_id', projectId)
        .eq('document_type', 'CHAPTER')
        .is('sync_deleted_at', null)
        .range(offset, offset + 499);
      if (result.error) throw mapStoryDatabaseError(result.error);
      const rows = (result.data ?? []) as Array<{
        id: string;
        slug: string;
        title: string | null;
        metadata_json: Record<string, unknown> | null;
      }>;
      for (const row of rows) {
        const metadata = row.metadata_json ?? {};
        const explicit = Number(metadata.chapterNumber);
        const identity =
          Number.isInteger(explicit) && explicit > 0
            ? explicit
            : ([metadata.sourcePath, metadata.externalId, row.slug]
                .map((value) =>
                  typeof value === 'string' ? storyChapterNumber(value) : null,
                )
                .find((value) => value !== null) ??
              // Admin-created chapters may carry the number only in the
              // title ("Chương 1: ..."), as timeline_chapter_number does.
              titleChapterNumber(row.title));
        if (identity === chapterNumber)
          matches.push({ id: row.id, slug: row.slug });
      }
      if (rows.length < 500) break;
    }
    return matches;
  }

  async listChapterOwners(projectId: string) {
    const client = this.supabase.createServiceRoleClient();
    const owners: Array<{
      id: string;
      slug: string;
      title: string;
      metadata_json: Record<string, unknown> | null;
      current_raw_version_id: string | null;
      current_author_view_version_id: string | null;
      current_edit_version_id: string | null;
      current_public_version_id: string | null;
      current_active_version_id: string | null;
      current_approved_version_id: string | null;
    }> = [];
    for (let offset = 0; ; offset += 500) {
      const result = await client
        .from('story_documents')
        .select(
          'id,slug,title,metadata_json,current_raw_version_id,current_edit_version_id,current_public_version_id,current_active_version_id,current_author_view_version_id,current_approved_version_id',
        )
        .eq('project_id', projectId)
        .eq('document_type', 'CHAPTER')
        .is('sync_deleted_at', null)
        .order('id', { ascending: true })
        .range(offset, offset + 499);
      if (result.error) throw mapStoryDatabaseError(result.error);
      const page = (result.data ?? []) as typeof owners;
      owners.push(...page);
      if (page.length < 500) break;
    }
    return owners;
  }

  async listActiveDocuments(
    projectId: string,
    options: {
      limit?: number;
      documentTypes?: string[];
      documentIds?: string[];
      chapterPayload?: 'FULL' | 'NO_MARKDOWN' | 'METADATA';
      chapterSource?: 'LEGACY' | 'PUBLIC_FIRST';
      contentDocumentTypes?: string[];
    } = {},
  ) {
    const client = this.supabase.createServiceRoleClient();
    const rows: DocumentRow[] = [];
    const pageSize = 200;
    const limit = options.limit;

    for (
      let offset = 0;
      limit === undefined || offset < limit;
      offset += pageSize
    ) {
      const size =
        limit === undefined ? pageSize : Math.min(pageSize, limit - offset);
      let query = client
        .from('story_documents')
        .select(
          'id,sync_revision,approved_revision,document_type,slug,title,current_active_version_id,current_approved_version_id,current_public_version_id,current_raw_version_id,current_edit_version_id,current_author_view_version_id,metadata_json',
        )
        .eq('project_id', projectId)
        .is('sync_deleted_at', null)
        .not('document_type', 'like', 'NOVEL_OS_DATA:%')
        .or(
          options.chapterSource === 'PUBLIC_FIRST'
            ? 'current_active_version_id.not.is.null,current_approved_version_id.not.is.null,current_public_version_id.not.is.null'
            : 'current_author_view_version_id.not.is.null,current_public_version_id.not.is.null,current_edit_version_id.not.is.null,current_raw_version_id.not.is.null,current_active_version_id.not.is.null,current_approved_version_id.not.is.null,document_type.eq.CHAPTER',
        );
      if (options.documentTypes?.length) {
        query = query.in('document_type', options.documentTypes);
      }
      if (options.documentIds?.length)
        query = query.in('id', options.documentIds);
      const documents = await query
        // Keyset-stable order prevents gaps and duplicate rows across offset pages.
        .order('id', { ascending: true })
        .range(offset, offset + size - 1);
      if (documents.error) throw mapStoryDatabaseError(documents.error);

      const page = (documents.data ?? []) as DocumentRow[];
      rows.push(...page);
      if (page.length < size) break;
    }

    // A chapter may have RAW versions even when its denormalized RAW pointer
    // is absent. Resolve that fallback from the owner's version group, not
    // from list metadata or the numeric recency of EDIT/APPROVED branches.
    const rawFallbackOwnerIds =
      options.chapterSource === 'PUBLIC_FIRST'
        ? []
        : rows
            .filter(
              (row) =>
                row.document_type === 'CHAPTER' &&
                !row.current_author_view_version_id &&
                !row.current_public_version_id,
            )
            .map((row) => row.id);
    const latestRawByOwner = new Map<string, string>();
    for (let offset = 0; offset < rawFallbackOwnerIds.length; offset += 100) {
      const rawRows = await client
        .from('story_document_versions')
        .select('id,document_id,version_number')
        .in('document_id', rawFallbackOwnerIds.slice(offset, offset + 100))
        .eq('version_kind', 'RAW')
        .eq('status', 'RAW')
        .order('version_number', { ascending: false });
      if (rawRows.error) throw mapStoryDatabaseError(rawRows.error);
      for (const version of (rawRows.data ?? []) as Array<{
        id: string;
        document_id: string;
        version_number: number;
      }>) {
        if (!latestRawByOwner.has(version.document_id))
          latestRawByOwner.set(version.document_id, version.id);
      }
    }

    const chapterVersionId = (row: DocumentRow) =>
      options.chapterSource === 'PUBLIC_FIRST'
        ? // Reader/public projection deliberately ignores private author selection.
          (row.current_public_version_id ??
          row.current_approved_version_id ??
          row.current_active_version_id)
        : row.current_author_view_version_id || row.current_public_version_id
          ? (chapterEditorCandidates(row)[0]?.id ?? null)
          : (latestRawByOwner.get(row.id) ?? null);
    const versionIds = rows
      .map((row) =>
        row.document_type === 'CHAPTER'
          ? chapterVersionId(row)
          : row.current_active_version_id,
      )
      .filter((id): id is string => Boolean(id));
    if (!versionIds.length) return [];

    const versionRows: DocumentVersionRow[] = [];
    const chapterPayload = options.chapterPayload ?? 'FULL';
    const metadataIds = rows
      .filter((row) =>
        row.document_type === 'CHAPTER'
          ? chapterPayload === 'METADATA'
          : options.contentDocumentTypes !== undefined &&
            !options.contentDocumentTypes.includes(row.document_type),
      )
      .map((row) =>
        row.document_type === 'CHAPTER'
          ? chapterVersionId(row)
          : row.current_active_version_id,
      )
      .filter((id): id is string => Boolean(id));
    const noMarkdownIds =
      chapterPayload === 'NO_MARKDOWN'
        ? rows
            .filter((row) => row.document_type === 'CHAPTER')
            .map(chapterVersionId)
            .filter((id): id is string => Boolean(id))
        : [];
    const reducedSet = new Set([...metadataIds, ...noMarkdownIds]);
    const fullIds = versionIds.filter((id) => !reducedSet.has(id));
    const baseColumns =
      'id,document_id,version_number,version_kind,status,base_version_id,knowledge_version,created_by_type,created_by_id,change_summary,created_at,reviewed_by,reviewed_at';
    const fetchVersions = async (
      ids: string[],
      columns: string,
      omitted: 'NONE' | 'MARKDOWN' | 'ALL',
    ) => {
      for (let offset = 0; offset < ids.length; offset += 100) {
        const versions = await client
          .from('story_document_versions')
          .select(columns)
          .in('id', ids.slice(offset, offset + 100));
        if (versions.error) throw mapStoryDatabaseError(versions.error);
        versionRows.push(
          ...((versions.data ?? []) as unknown as DocumentVersionRow[]).map(
            (version) => ({
              ...version,
              ...(omitted !== 'NONE' ? { content_md: '' } : {}),
              ...(omitted === 'ALL' ? { content_json: null } : {}),
            }),
          ),
        );
      }
    };
    await fetchVersions(
      fullIds,
      `${baseColumns},content_md,content_json`,
      'NONE',
    );
    if (noMarkdownIds.length)
      await fetchVersions(
        noMarkdownIds,
        `${baseColumns},content_json`,
        'MARKDOWN',
      );
    if (metadataIds.length)
      await fetchVersions(metadataIds, baseColumns, 'ALL');

    const byId = new Map(versionRows.map((row) => [row.id, row]));
    return rows.flatMap((document) => {
      const versionId =
        document.document_type === 'CHAPTER'
          ? chapterVersionId(document)
          : document.current_active_version_id;
      const version = versionId ? byId.get(versionId) : null;
      return version ? [{ document, version }] : [];
    });
  }

  async listActiveEntities(
    projectId: string,
    limit?: number,
    entityIds?: string[],
    entityTypes?: string[],
  ) {
    const client = this.supabase.createServiceRoleClient();
    const rows: EntityRow[] = [];
    const pageSize = 200;

    for (
      let offset = 0;
      limit === undefined || offset < limit;
      offset += pageSize
    ) {
      const size =
        limit === undefined ? pageSize : Math.min(pageSize, limit - offset);
      let query = client
        .from('story_entities')
        .select(
          'id,sync_revision,entity_type,canonical_name,slug,active_version_id,metadata_json',
        )
        .eq('project_id', projectId)
        .is('sync_deleted_at', null)
        .not('active_version_id', 'is', null);
      if (entityIds?.length) query = query.in('id', entityIds);
      if (entityTypes?.length) query = query.in('entity_type', entityTypes);
      const entities = await query
        .order('id', { ascending: true })
        .range(offset, offset + size - 1);
      if (entities.error) throw mapStoryDatabaseError(entities.error);

      const page = (entities.data ?? []) as EntityRow[];
      rows.push(...page);
      if (page.length < size) break;
    }

    const versionIds = rows
      .map((row) => row.active_version_id)
      .filter((id): id is string => Boolean(id));
    if (!versionIds.length) return [];

    const versionRows: EntityVersionRow[] = [];
    for (let offset = 0; offset < versionIds.length; offset += 100) {
      const versions = await client
        .from('story_entity_versions')
        .select(
          'id,entity_id,version_number,status,data_json,content_md,base_version_id,knowledge_version,created_by_type,created_by_id,created_at,reviewed_by,reviewed_at',
        )
        .in('id', versionIds.slice(offset, offset + 100));
      if (versions.error) throw mapStoryDatabaseError(versions.error);
      versionRows.push(...((versions.data ?? []) as EntityVersionRow[]));
    }

    const byId = new Map(versionRows.map((row) => [row.id, row]));
    return rows.flatMap((entity) => {
      const version = entity.active_version_id
        ? byId.get(entity.active_version_id)
        : null;
      return version ? [{ entity, version }] : [];
    });
  }

  /**
   * Index candidate owner IDs in PostgreSQL, with the same project and active
   * owner-version predicates as direct reads. Never search other authors'
   * versions (or stale versions) before applying the project constraint.
   */
  async searchActiveDocuments(
    projectId: string,
    searchText: string,
    limit = 60,
  ) {
    const bounded = Math.max(1, Math.min(120, limit));
    if (!searchText.trim())
      return this.listActiveDocuments(projectId, { limit: bounded });
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('novelos_mcp_search_story_candidate_ids', {
        p_project_id: projectId,
        p_search: searchText,
        p_kind: 'DOCUMENT',
        p_limit: bounded,
      });
    if (error) throw mapStoryDatabaseError(error);
    const ids = (data ?? []) as string[];
    return ids.length
      ? this.listActiveDocuments(projectId, {
          limit: bounded,
          documentIds: ids,
        })
      : [];
  }

  async searchActiveEntities(
    projectId: string,
    searchText: string,
    limit = 60,
  ) {
    const bounded = Math.max(1, Math.min(120, limit));
    if (!searchText.trim()) return this.listActiveEntities(projectId, bounded);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('novelos_mcp_search_story_candidate_ids', {
        p_project_id: projectId,
        p_search: searchText,
        p_kind: 'ENTITY',
        p_limit: bounded,
      });
    if (error) throw mapStoryDatabaseError(error);
    const ids = (data ?? []) as string[];
    return ids.length ? this.listActiveEntities(projectId, bounded, ids) : [];
  }

  async getEntity(projectId: string, entityRef: string) {
    const client = this.supabase.createServiceRoleClient();
    const select =
      'id,sync_revision,entity_type,canonical_name,slug,active_version_id,metadata_json';
    const findOwner = (column: 'id' | 'slug' | 'canonical_name') =>
      client
        .from('story_entities')
        .select(select)
        .eq('project_id', projectId)
        .eq(column, entityRef)
        .is('sync_deleted_at', null)
        .not('active_version_id', 'is', null)
        .maybeSingle<EntityRow>();

    const bySlug = await findOwner('slug');
    if (bySlug.error) throw mapStoryDatabaseError(bySlug.error);
    let entity = bySlug.data;

    if (!entity && UUID_PATTERN.test(entityRef)) {
      const byId = await findOwner('id');
      if (byId.error) throw mapStoryDatabaseError(byId.error);
      entity = byId.data;
    }

    if (!entity) {
      const byName = await findOwner('canonical_name');
      if (byName.error) throw mapStoryDatabaseError(byName.error);
      entity = byName.data;
    }

    if (!entity?.active_version_id) return null;
    const version = await client
      .from('story_entity_versions')
      .select(
        'id,entity_id,version_number,status,data_json,content_md,base_version_id,knowledge_version,created_by_type,created_by_id,created_at,reviewed_by,reviewed_at',
      )
      .eq('id', entity.active_version_id)
      .eq('entity_id', entity.id)
      .maybeSingle<EntityVersionRow>();
    if (version.error) throw mapStoryDatabaseError(version.error);
    return version.data ? { entity, version: version.data } : null;
  }

  async getDocument(
    projectId: string,
    documentRef: string,
    preferAuthorWorking = false,
    includeContent = true,
    requestedChapterBranch?: 'CURRENT' | 'APPROVED' | 'ORIGINAL',
  ) {
    // Keep the legacy boolean parameter for call-site compatibility; all
    // implicit chapter reads now mean CURRENT. Historical reads must name a branch.
    void preferAuthorWorking;
    const chapterBranch = requestedChapterBranch ?? 'CURRENT';
    // CURRENT chapter reads always use the owner-version resolver. Explicit
    // APPROVED/ORIGINAL compatibility reads retain their requested branch.
    if (chapterBranch === 'CURRENT') {
      const creative = await this.getCreativeChapter(
        projectId,
        documentRef,
        includeContent,
      );
      if (creative) return creative;
    }
    const client = this.supabase.createServiceRoleClient();
    const select =
      'id,sync_revision,approved_revision,document_type,slug,title,current_active_version_id,current_approved_version_id,current_raw_version_id,current_public_version_id,current_author_view_version_id,metadata_json';
    const versionSelect =
      'id,document_id,version_number,version_kind,status,base_version_id,knowledge_version,created_by_type,created_by_id,change_summary,created_at,updated_at,reviewed_by,reviewed_at' +
      (includeContent ? ',content_md,content_json' : '');
    const needsChapterOwner = chapterBranch === 'CURRENT';

    let bySlugQuery = client
      .from('story_documents')
      .select(select)
      .eq('project_id', projectId)
      .eq('slug', documentRef)
      .is('sync_deleted_at', null)
      .not('document_type', 'like', 'NOVEL_OS_DATA:%');
    if (needsChapterOwner)
      bySlugQuery = bySlugQuery.neq('document_type', 'CHAPTER');
    if (chapterBranch !== 'ORIGINAL') {
      bySlugQuery = bySlugQuery.or(
        'current_active_version_id.not.is.null,current_approved_version_id.not.is.null,current_raw_version_id.not.is.null,current_public_version_id.not.is.null,current_author_view_version_id.not.is.null',
      );
    }
    const bySlug = await bySlugQuery.maybeSingle<DocumentRow>();
    if (bySlug.error) throw mapStoryDatabaseError(bySlug.error);

    let document = bySlug.data;
    if (!document && UUID_PATTERN.test(documentRef)) {
      let byIdQuery = client
        .from('story_documents')
        .select(select)
        .eq('project_id', projectId)
        .eq('id', documentRef)
        .is('sync_deleted_at', null)
        .not('document_type', 'like', 'NOVEL_OS_DATA:%');
      if (needsChapterOwner)
        byIdQuery = byIdQuery.neq('document_type', 'CHAPTER');
      if (chapterBranch !== 'ORIGINAL') {
        byIdQuery = byIdQuery.or(
          'current_active_version_id.not.is.null,current_approved_version_id.not.is.null,current_raw_version_id.not.is.null,current_public_version_id.not.is.null,current_author_view_version_id.not.is.null',
        );
      }
      const byId = await byIdQuery.maybeSingle<DocumentRow>();
      if (byId.error) throw mapStoryDatabaseError(byId.error);
      document = byId.data;
    }

    if (!document && UUID_PATTERN.test(documentRef)) {
      // The admin editor shows sync_id as the record ID; accept it as well.
      let bySyncIdQuery = client
        .from('story_documents')
        .select(select)
        .eq('project_id', projectId)
        .eq('sync_id', documentRef)
        .is('sync_deleted_at', null)
        .not('document_type', 'like', 'NOVEL_OS_DATA:%');
      if (needsChapterOwner)
        bySyncIdQuery = bySyncIdQuery.neq('document_type', 'CHAPTER');
      if (chapterBranch !== 'ORIGINAL') {
        bySyncIdQuery = bySyncIdQuery.or(
          'current_active_version_id.not.is.null,current_approved_version_id.not.is.null,current_raw_version_id.not.is.null,current_public_version_id.not.is.null,current_author_view_version_id.not.is.null',
        );
      }
      const bySyncId = await bySyncIdQuery.maybeSingle<DocumentRow>();
      if (bySyncId.error) throw mapStoryDatabaseError(bySyncId.error);
      document = bySyncId.data;
    }

    if (!document) {
      let bySourcePathQuery = client
        .from('story_documents')
        .select(select)
        .eq('project_id', projectId)
        .eq('metadata_json->>sourcePath', documentRef)
        .is('sync_deleted_at', null)
        .not('document_type', 'like', 'NOVEL_OS_DATA:%');
      if (needsChapterOwner)
        bySourcePathQuery = bySourcePathQuery.neq('document_type', 'CHAPTER');
      if (chapterBranch !== 'ORIGINAL') {
        bySourcePathQuery = bySourcePathQuery.or(
          'current_active_version_id.not.is.null,current_approved_version_id.not.is.null,current_raw_version_id.not.is.null,current_public_version_id.not.is.null,current_author_view_version_id.not.is.null',
        );
      }
      const bySourcePath = await bySourcePathQuery.maybeSingle<DocumentRow>();
      if (bySourcePath.error) throw mapStoryDatabaseError(bySourcePath.error);
      document = bySourcePath.data;
    }

    if (!document) return null;
    const isChapter = document.document_type === 'CHAPTER';
    const importedOriginalId = document.metadata_json?.importOriginalVersionId;
    const versionId = isChapter
      ? chapterBranch === 'APPROVED'
        ? (document.current_approved_version_id ??
          document.current_active_version_id)
        : chapterBranch === 'ORIGINAL'
          ? typeof importedOriginalId === 'string'
            ? importedOriginalId
            : null
          : (document.current_active_version_id ??
            document.current_approved_version_id ??
            document.current_raw_version_id)
      : document.current_active_version_id;
    if (!versionId) return null;

    const version = await client
      .from('story_document_versions')
      .select(versionSelect)
      .eq('document_id', document.id)
      .eq('id', versionId)
      .maybeSingle<DocumentVersionRow>();
    if (version.error) throw mapStoryDatabaseError(version.error);
    if (!version.data) return null;
    if (
      isChapter &&
      chapterBranch === 'APPROVED' &&
      !(
        ['APPROVED', 'WORKING'].includes(version.data.version_kind) &&
        version.data.status === 'APPROVED'
      )
    )
      return null;

    return {
      document,
      version: includeContent
        ? version.data
        : { ...version.data, content_md: '', content_json: null },
    };
  }

  async getPublishedChapter(projectId: string, documentId: string) {
    const client = this.supabase.createServiceRoleClient();
    const document = await client
      .from('story_documents')
      .select(
        'id,slug,title,document_type,metadata_json,current_public_version_id',
      )
      .eq('project_id', projectId)
      .eq('id', documentId)
      .eq('document_type', 'CHAPTER')
      .is('sync_deleted_at', null)
      .maybeSingle<
        Pick<
          DocumentRow,
          | 'id'
          | 'slug'
          | 'title'
          | 'document_type'
          | 'metadata_json'
          | 'current_public_version_id'
        >
      >();
    if (document.error) throw mapStoryDatabaseError(document.error);
    const owner = document.data;
    if (!owner?.current_public_version_id) return null;

    const version = await client
      .from('story_document_versions')
      .select('id,document_id,version_number,version_kind,status,content_md')
      .eq('id', owner.current_public_version_id)
      .eq('document_id', owner.id)
      .eq('version_kind', 'PUBLIC')
      .eq('status', 'PUBLISHED')
      .maybeSingle<
        Pick<
          DocumentVersionRow,
          | 'id'
          | 'document_id'
          | 'version_number'
          | 'version_kind'
          | 'status'
          | 'content_md'
        >
      >();
    if (version.error) throw mapStoryDatabaseError(version.error);
    return version.data ? { document: owner, version: version.data } : null;
  }

  async getCreativeChapter(
    projectId: string,
    documentRef: string,
    includeContent = true,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const ownerColumns =
      'id,sync_revision,approved_revision,document_type,slug,title,current_active_version_id,current_approved_version_id,current_raw_version_id,current_edit_version_id,current_public_version_id,current_author_view_version_id,metadata_json';
    const bySlug = await client
      .from('story_documents')
      .select(ownerColumns)
      .eq('project_id', projectId)
      .eq('document_type', 'CHAPTER')
      .eq('slug', documentRef)
      .is('sync_deleted_at', null)
      .maybeSingle<DocumentRow>();
    if (bySlug.error) throw mapStoryDatabaseError(bySlug.error);
    let document = bySlug.data;
    if (!document && UUID_PATTERN.test(documentRef)) {
      const byId = await client
        .from('story_documents')
        .select(ownerColumns)
        .eq('project_id', projectId)
        .eq('document_type', 'CHAPTER')
        .eq('id', documentRef)
        .is('sync_deleted_at', null)
        .maybeSingle<DocumentRow>();
      if (byId.error) throw mapStoryDatabaseError(byId.error);
      document = byId.data;
    }
    if (!document && UUID_PATTERN.test(documentRef)) {
      // The admin editor shows sync_id as the record ID; accept it as well.
      const bySyncId = await client
        .from('story_documents')
        .select(ownerColumns)
        .eq('project_id', projectId)
        .eq('document_type', 'CHAPTER')
        .eq('sync_id', documentRef)
        .is('sync_deleted_at', null)
        .maybeSingle<DocumentRow>();
      if (bySyncId.error) throw mapStoryDatabaseError(bySyncId.error);
      document = bySyncId.data;
    }
    if (!document) {
      const bySourcePath = await client
        .from('story_documents')
        .select(ownerColumns)
        .eq('project_id', projectId)
        .eq('document_type', 'CHAPTER')
        .eq('metadata_json->>sourcePath', documentRef)
        .is('sync_deleted_at', null)
        .maybeSingle<DocumentRow>();
      if (bySourcePath.error) throw mapStoryDatabaseError(bySourcePath.error);
      document = bySourcePath.data;
    }
    const chapterNumber = storyChapterNumber(documentRef);
    if (!document && chapterNumber !== null) {
      // A deleted chapter can reserve either its numeric legacy slug ("1")
      // or a newer chapter-title slug. Resolve both through the single live
      // chapter owner rather than reading a tombstone.
      const owners = await this.findChapterOwners(projectId, chapterNumber);
      if (owners.length > 1) {
        throw storyError(
          'VERSION_CONFLICT',
          'More than one active chapter owner matches the requested chapter number.',
          {
            chapterNumber,
            ownerIds: owners.map((row) => row.id),
          },
        );
      }
      if (owners.length === 1) {
        const byChapterNumber = await client
          .from('story_documents')
          .select(ownerColumns)
          .eq('project_id', projectId)
          .eq('document_type', 'CHAPTER')
          .eq('id', owners[0].id)
          .is('sync_deleted_at', null)
          .maybeSingle<DocumentRow>();
        if (byChapterNumber.error)
          throw mapStoryDatabaseError(byChapterNumber.error);
        document = byChapterNumber.data;
      }
    }
    if (!document) return null;

    const summaryColumns =
      'id,document_id,version_kind,status,version_number,created_by_type';
    const pinnedIds = [
      document.current_author_view_version_id,
      document.current_public_version_id,
      document.current_edit_version_id,
      document.current_raw_version_id,
      document.current_active_version_id,
      document.current_approved_version_id,
    ].filter((id): id is string => Boolean(id));
    const pinned = pinnedIds.length
      ? await client
          .from('story_document_versions')
          .select(summaryColumns)
          .eq('document_id', document.id)
          .in('id', [...new Set(pinnedIds)])
      : { data: [] as ChapterVersionSummaryRow[], error: null };
    if (pinned.error) throw mapStoryDatabaseError(pinned.error);
    // Only RAW may be used as the final fallback. A numerically newer
    // EDIT or legacy APPROVED version is not the current manuscript source.
    // Query the highest-numbered RAW directly so an unrelated newer EDIT
    // cannot hide the RAW fallback when Active and Public pointers are absent.
    const latestRawVersion =
      !document.current_author_view_version_id &&
      !document.current_public_version_id
        ? await client
            .from('story_document_versions')
            .select(summaryColumns)
            .eq('document_id', document.id)
            .eq('version_kind', 'RAW')
            .eq('status', 'RAW')
            .order('version_number', { ascending: false })
            .limit(1)
        : { data: [], error: null };
    if (latestRawVersion.error)
      throw mapStoryDatabaseError(latestRawVersion.error);

    const source = selectChapterContentSource(document, [
      ...((pinned.data ?? []) as ChapterVersionSummaryRow[]),
      ...((latestRawVersion.data ?? []) as ChapterVersionSummaryRow[]),
    ]);
    if (!source) return null;
    const versionColumns =
      'id,document_id,version_number,version_kind,status,base_version_id,knowledge_version,created_by_type,created_by_id,change_summary,created_at,updated_at,reviewed_by,reviewed_at' +
      (includeContent ? ',content_md,content_json' : '');
    const selected = await client
      .from('story_document_versions')
      .select(versionColumns)
      .eq('document_id', document.id)
      .eq('id', source.versionId)
      .maybeSingle<DocumentVersionRow>();
    if (selected.error) throw mapStoryDatabaseError(selected.error);
    if (!selected.data) return null;
    return {
      document,
      version: includeContent
        ? selected.data
        : { ...selected.data, content_md: '', content_json: null },
      source,
    };
  }

  async getDocumentOwnerById(projectId: string, documentId: string) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_documents')
      .select('id,document_type')
      .eq('project_id', projectId)
      .eq('id', documentId)
      .is('sync_deleted_at', null)
      .maybeSingle<{ id: string; document_type: string }>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async getDocumentVersion(
    projectId: string,
    versionId: string,
    includeContent = true,
  ) {
    if (!UUID_PATTERN.test(versionId)) return null;
    const client = this.supabase.createServiceRoleClient();
    const version = await client
      .from('story_document_versions')
      .select(
        'id,document_id,version_number,version_kind,status,base_version_id,knowledge_version,created_by_type,created_by_id,change_summary,created_at,reviewed_by,reviewed_at' +
          (includeContent ? ',content_md,content_json' : ''),
      )
      .eq('id', versionId)
      .maybeSingle<DocumentVersionRow>();
    if (version.error) throw mapStoryDatabaseError(version.error);
    if (!version.data) return null;
    const document = await client
      .from('story_documents')
      .select(
        'id,sync_revision,approved_revision,document_type,slug,title,current_active_version_id,current_approved_version_id,metadata_json',
      )
      .eq('project_id', projectId)
      .eq('id', version.data.document_id)
      .is('sync_deleted_at', null)
      .maybeSingle<DocumentRow>();
    if (document.error) throw mapStoryDatabaseError(document.error);
    return document.data
      ? {
          document: document.data,
          version: includeContent
            ? version.data
            : { ...version.data, content_md: '', content_json: null },
        }
      : null;
  }

  async readDocumentPage(
    projectId: string,
    versionId: string,
    field: 'MARKDOWN' | 'JSON',
    offset: number,
    limit: number,
  ): Promise<{
    versionId: string;
    ownerRevision: number;
    requiresVisibilityFiltering: boolean;
    contentPage?: string;
    totalChars?: number;
    nextOffset?: number | null;
  }> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('novelos_mcp_read_story_document_page', {
        p_project_id: projectId,
        p_version_id: versionId,
        p_field: field,
        p_offset: offset,
        p_limit: Math.min(limit, 2_147_483_647),
      });
    if (error) throw mapStoryDatabaseError(error);
    return data as {
      versionId: string;
      ownerRevision: number;
      requiresVisibilityFiltering: boolean;
      contentPage?: string;
      totalChars?: number;
      nextOffset?: number | null;
    };
  }

  async findDocumentBySourcePath(projectId: string, sourcePath: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_documents')
      .select('id,document_type,slug,title,metadata_json')
      .eq('project_id', projectId)
      .eq('metadata_json->>sourcePath', sourcePath)
      .is('sync_deleted_at', null)
      .limit(1)
      .maybeSingle<DocumentRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async findEntityBySourcePath(
    projectId: string,
    sourcePath: string,
    excludeEntityId?: string,
  ) {
    const client = this.supabase.createServiceRoleClient();
    let query = client
      .from('story_entities')
      .select('id,entity_type,canonical_name,slug,metadata_json')
      .eq('project_id', projectId)
      .eq('metadata_json->>sourcePath', sourcePath)
      .is('sync_deleted_at', null);
    if (excludeEntityId) query = query.neq('id', excludeEntityId);
    const { data, error } = await query.limit(1).maybeSingle<EntityRow>();
    if (error) throw mapStoryDatabaseError(error);
    return data;
  }

  async findCanonDocumentTarget(
    projectId: string,
    sourcePath: string,
    slug: string,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const select =
      'id,sync_revision,approved_revision,document_type,slug,title,current_active_version_id,current_approved_version_id,metadata_json';
    const bySourcePath = await client
      .from('story_documents')
      .select(select)
      .eq('project_id', projectId)
      .eq('metadata_json->>sourcePath', sourcePath)
      .is('sync_deleted_at', null)
      .limit(1)
      .maybeSingle<DocumentRow>();
    if (bySourcePath.error) throw mapStoryDatabaseError(bySourcePath.error);
    if (bySourcePath.data)
      return { document: bySourcePath.data, match: 'SOURCE_PATH' as const };

    const bySlug = await client
      .from('story_documents')
      .select(select)
      .eq('project_id', projectId)
      .eq('document_type', 'CANON')
      .eq('slug', slug)
      .is('sync_deleted_at', null)
      .limit(1)
      .maybeSingle<DocumentRow>();
    if (bySlug.error) throw mapStoryDatabaseError(bySlug.error);
    return bySlug.data
      ? { document: bySlug.data, match: 'SLUG' as const }
      : null;
  }

  async listOutlineRefinementCandidates(
    projectId: string,
    documentRef: string,
  ): Promise<OutlineRefinementCandidate[]> {
    const client = this.supabase.createServiceRoleClient();
    const ownerSelect = 'id,slug,document_type,current_active_version_id';
    const bySlug = await client
      .from('story_documents')
      .select(ownerSelect)
      .eq('project_id', projectId)
      .eq('slug', documentRef)
      .is('sync_deleted_at', null)
      .in('document_type', ['ARC_OUTLINE', 'CHAPTER_OUTLINE'])
      .maybeSingle<{
        id: string;
        slug: string;
        document_type: string;
        current_active_version_id: string | null;
      }>();
    if (bySlug.error) throw mapStoryDatabaseError(bySlug.error);

    let owner = bySlug.data;
    if (!owner && UUID_PATTERN.test(documentRef)) {
      const byId = await client
        .from('story_documents')
        .select(ownerSelect)
        .eq('project_id', projectId)
        .eq('id', documentRef)
        .is('sync_deleted_at', null)
        .in('document_type', ['ARC_OUTLINE', 'CHAPTER_OUTLINE'])
        .maybeSingle<{
          id: string;
          slug: string;
          document_type: string;
          current_active_version_id: string | null;
        }>();
      if (byId.error) throw mapStoryDatabaseError(byId.error);
      owner = byId.data;
    }
    if (!owner) return [];

    const candidates: OutlineRefinementCandidate[] = [];
    const versionIds = new Set<string>();
    if (owner.current_active_version_id) {
      const { data, error } = await client
        .from('story_document_versions')
        .select('id,status,content_json')
        .eq('id', owner.current_active_version_id)
        .eq('document_id', owner.id)
        .maybeSingle<{
          id: string;
          status: string;
          content_json: Record<string, unknown> | null;
        }>();
      if (error) throw mapStoryDatabaseError(error);
      if (data?.status === 'APPROVED') {
        versionIds.add(data.id);
        candidates.push({
          outlineId: owner.id,
          versionId: data.id,
          status: 'APPROVED',
          reviewId: null,
          contentJson: data.content_json,
        });
      }
    }

    return candidates;
  }

  // NOTE (refinesFrom resolve-latest): parentVersionId here must be the
  // parent node's CURRENT active version id. Callers resolve it by node
  // identity at read time (see outlineRefinementChildren /
  // getOutlineRefinementChildren) — never pass a proposal-snapshot id
  // (contentVersionId): edges are rebound to the active version on approval,
  // so a snapshot id matches no live edge.
  async listOutlineRefinementChildren(params: {
    projectId: string;
    parentDocumentId: string;
    parentVersionId: string;
    parentStableId: string;
    includeStale?: boolean;
  }): Promise<OutlineRefinementEdge[]> {
    const client = this.supabase.createServiceRoleClient();
    const query = client
      .from('outline_refinement_edges')
      .select(
        'id,review_id,parent_document_id,parent_version_id,parent_stable_id,child_document_id,child_version_id,child_stable_id,parent_resolution_level,child_resolution_level,status',
      )
      .eq('project_id', params.projectId)
      .eq('parent_document_id', params.parentDocumentId)
      .eq('parent_version_id', params.parentVersionId)
      .eq('parent_stable_id', params.parentStableId)
      .in(
        'status',
        params.includeStale
          ? ['PENDING_REVIEW', 'APPROVED', 'STALE', 'REJECTED', 'SUPERSEDED']
          : ['PENDING_REVIEW', 'APPROVED'],
      )
      .order('child_resolution_level', { ascending: true })
      .order('child_stable_id', { ascending: true })
      .limit(OUTLINE_REFINEMENT_CHILD_LIMIT + 1);
    const { data, error } = await query;
    if (error) throw mapStoryDatabaseError(error);
    const edges = (data ?? []) as OutlineRefinementEdge[];
    if (!edges.length) return [];

    const childDocumentIds = [
      ...new Set(edges.map((edge) => edge.child_document_id)),
    ];
    const childVersionIds = [
      ...new Set(edges.map((edge) => edge.child_version_id)),
    ];
    const reviewIds = [...new Set(edges.map((edge) => edge.review_id))];
    const [documents, versions, reviews] = await Promise.all([
      client
        .from('story_documents')
        .select('id,title,slug,sync_deleted_at')
        .eq('project_id', params.projectId)
        .in('id', childDocumentIds),
      client
        .from('story_document_versions')
        .select('id,content_json')
        .in('id', childVersionIds),
      client
        .from('review_items')
        .select('id,title,status,reviewed_at')
        .eq('project_id', params.projectId)
        .in('id', reviewIds),
    ]);
    for (const result of [documents, versions, reviews]) {
      if (result.error) throw mapStoryDatabaseError(result.error);
    }
    const documentById = new Map(
      (
        (documents.data ?? []) as Array<{
          id: string;
          title: string;
          slug: string;
          sync_deleted_at: string | null;
        }>
      ).map((row) => [row.id, row]),
    );
    const versionById = new Map(
      (
        (versions.data ?? []) as Array<{
          id: string;
          content_json: Record<string, unknown> | null;
        }>
      ).map((row) => [row.id, row]),
    );
    const reviewById = new Map(
      (
        (reviews.data ?? []) as Array<{
          id: string;
          title: string;
          status: string;
          reviewed_at: string | null;
        }>
      ).map((row) => [row.id, row]),
    );
    const hydrated = edges.map((edge) => {
      const document = documentById.get(edge.child_document_id);
      const version = versionById.get(edge.child_version_id);
      const review = reviewById.get(edge.review_id);
      const units = Array.isArray(version?.content_json?.outlineUnits)
        ? version.content_json.outlineUnits
        : [];
      const unit = units.find(
        (candidate) =>
          candidate &&
          typeof candidate === 'object' &&
          (candidate as Record<string, unknown>).stableId ===
            edge.child_stable_id,
      );
      const outlineUnit =
        unit && typeof unit === 'object'
          ? (unit as Record<string, unknown>)
          : null;
      return {
        ...edge,
        title:
          typeof outlineUnit?.title === 'string'
            ? outlineUnit.title
            : (review?.title ?? document?.title ?? edge.child_stable_id),
        summary:
          typeof outlineUnit?.summary === 'string' ? outlineUnit.summary : null,
        outlineUnit,
        reviewStatus: review?.status ?? null,
        outlineSlug: document?.slug ?? null,
      };
    });

    if (params.includeStale) return hydrated;
    // Re-approving a stale outline creates a historical refinement edge for
    // the new proposal version while preserving the existing Working version.
    // Return only the latest APPROVED edge for each logical child node.
    // Pending review edges remain visible separately; historical edges remain
    // stored and available through includeStale.
    const current = new Map<string, (typeof hydrated)[number]>();
    for (const edge of hydrated) {
      // Keep historical lineage via includeStale, but never expose deleted
      // child documents as current graph nodes, even with APPROVED reviews.
      const childDocument = documentById.get(edge.child_document_id);
      if (!childDocument || childDocument.sync_deleted_at) continue;
      if (edge.status !== 'APPROVED') {
        current.set(`review:${edge.id}`, edge);
        continue;
      }
      const logicalKey = `approved:${edge.child_document_id}:${edge.child_resolution_level}:${edge.child_stable_id}`;
      const previous = current.get(logicalKey);
      if (!previous) {
        current.set(logicalKey, edge);
        continue;
      }
      const previousApprovedAt =
        reviewById.get(previous.review_id)?.reviewed_at ?? '';
      const approvedAt = reviewById.get(edge.review_id)?.reviewed_at ?? '';
      if (approvedAt >= previousApprovedAt) current.set(logicalKey, edge);
    }
    // Stable IDs identify nodes; they do not define the narrative sequence.
    // A later revision can insert a new first node without changing older IDs.
    const currentEdges = [...current.values()];
    const narrativeOrder = (edge: (typeof currentEdges)[number]) => {
      const value = edge.outlineUnit?.order;
      return typeof value === 'number' && Number.isInteger(value) && value > 0
        ? value
        : Number.MAX_SAFE_INTEGER;
    };
    return currentEdges.sort(
      (a, b) =>
        a.child_resolution_level - b.child_resolution_level ||
        a.child_document_id.localeCompare(b.child_document_id) ||
        narrativeOrder(a) - narrativeOrder(b) ||
        a.child_stable_id.localeCompare(b.child_stable_id),
    );
  }

  async createDocumentProposal(params: {
    projectId: string;
    documentType: string;
    slug: string;
    title: string;
    contentMd: string;
    contentJson?: Record<string, unknown> | null;
    baseVersionId?: string | null;
    baseOwnerRevision?: number | null;
    knowledgeVersion: number;
    reviewType: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('create_story_document_proposal', {
      p_project_id: params.projectId,
      p_document_type: params.documentType,
      p_slug: params.slug,
      p_title: params.title,
      p_content_md: params.contentMd,
      p_content_json: params.contentJson ?? null,
      p_base_version_id: params.baseVersionId ?? null,
      p_base_owner_revision: params.baseOwnerRevision ?? null,
      p_knowledge_version: params.knowledgeVersion,
      p_created_by_id: 'ltthiendao',
      p_review_type: params.reviewType,
      p_summary: params.summary,
      p_metadata_json: params.metadata ?? {},
    });
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async createChapterRaw(params: {
    projectId: string;
    documentType?: string;
    slug: string;
    title: string;
    contentMd: string;
    contentJson?: Record<string, unknown> | null;
    baseVersionId?: string | null;
    knowledgeVersion: number;
    summary: string;
    metadata?: Record<string, unknown>;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('save_ai_chapter_raw', {
      p_project_id: params.projectId,
      p_slug: params.slug,
      p_title: params.title,
      p_content_md: params.contentMd,
      p_content_json: params.contentJson ?? null,
      p_source_version_id: params.baseVersionId ?? null,
      p_knowledge_version: params.knowledgeVersion,
      p_created_by_id: 'ltthiendao',
      p_summary: params.summary,
      p_metadata_json: params.metadata ?? {},
    });
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async createEntityProposal(params: {
    projectId: string;
    entityType: string;
    slug: string;
    canonicalName: string;
    data: Record<string, unknown>;
    contentMd?: string;
    baseVersionId?: string | null;
    baseOwnerRevision?: number | null;
    knowledgeVersion: number;
    reviewType: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const sourcePath =
      typeof params.data.sourcePath === 'string'
        ? params.data.sourcePath
        : null;
    if (sourcePath) {
      if (
        !['CHARACTER', 'CHARACTER_REFERENCE'].includes(
          params.entityType.toUpperCase(),
        ) ||
        !/^characters\/(?:[\p{L}\p{N}_-][\p{L}\p{N}._-]*\/)*[\p{L}\p{N}_-][\p{L}\p{N}._-]*\.md$/u.test(
          sourcePath,
        )
      ) {
        throw storyError(
          'VALIDATION_ERROR',
          'Invalid character profile sourcePath',
          { sourcePath },
        );
      }
      const [documentOwner, entityOwner] = await Promise.all([
        client
          .from('story_documents')
          .select('id')
          .eq('project_id', params.projectId)
          .eq('metadata_json->>sourcePath', sourcePath)
          .is('sync_deleted_at', null)
          .limit(1)
          .maybeSingle(),
        client
          .from('story_entities')
          .select('id')
          .eq('project_id', params.projectId)
          .eq('metadata_json->>sourcePath', sourcePath)
          .is('sync_deleted_at', null)
          .limit(1)
          .maybeSingle(),
      ]);
      if (documentOwner.error) throw mapStoryDatabaseError(documentOwner.error);
      if (entityOwner.error) throw mapStoryDatabaseError(entityOwner.error);
      if (documentOwner.data || entityOwner.data) {
        throw storyError(
          'VALIDATION_ERROR',
          'Character sourcePath already belongs to another story owner',
          { sourcePath },
        );
      }
    }
    const { data, error } = await client.rpc('create_story_entity_proposal', {
      p_project_id: params.projectId,
      p_entity_type: params.entityType,
      p_slug: params.slug,
      p_canonical_name: params.canonicalName,
      p_data_json: Object.fromEntries(
        Object.entries(params.data).filter(([key]) => key !== 'sourcePath'),
      ),
      p_content_md: params.contentMd ?? '',
      p_base_version_id: params.baseVersionId ?? null,
      p_base_owner_revision: params.baseOwnerRevision ?? null,
      p_knowledge_version: params.knowledgeVersion,
      p_created_by_id: 'ltthiendao',
      p_review_type: params.reviewType,
      p_summary: params.summary,
      p_metadata_json: {
        ...(params.metadata ?? {}),
        ...(typeof params.data.sourcePath === 'string' &&
        params.data.sourcePath.startsWith('characters/')
          ? { sourcePath: params.data.sourcePath, sourceLifecycle: 'APPROVED' }
          : {}),
      },
    });
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async updateIdea(params: {
    projectId: string;
    ideaId: string;
    expectedRevision: string;
    tags?: string[];
    title: string;
    summary: string;
    contentMd: string;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_ideas')
      .update({
        title: params.title,
        summary: params.summary,
        content_md: params.contentMd,
        ...(params.tags !== undefined ? { tags: params.tags } : {}),
      })
      .eq('project_id', params.projectId)
      .eq('id', params.ideaId)
      .eq('updated_at', params.expectedRevision)
      .is('sync_deleted_at', null)
      .select('id,updated_at')
      .maybeSingle<{ id: string; updated_at: string }>();
    if (error) throw mapStoryDatabaseError(error);
    if (!data) {
      throw storyError(
        'VERSION_CONFLICT',
        'Idea is missing, deleted, or changed since it was read; reload it before editing',
      );
    }
    return {
      ideaId: data.id,
      status: 'UPDATED',
      contentRevision: data.updated_at,
    };
  }

  async createIdeaProposal(params: {
    projectId: string;
    title: string;
    summary: string;
    contentMd?: string;
    priority?: string;
    tags?: string[];
    origin?: string;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('create_story_idea_proposal', {
      p_project_id: params.projectId,
      p_title: params.title,
      p_summary: params.summary,
      p_content_md: params.contentMd ?? '',
      p_priority: params.priority ?? 'MEDIUM',
      p_tags: params.tags ?? [],
      p_created_by_id: 'ltthiendao',
      p_origin: params.origin ?? 'GPT',
    });
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async createMotifProposal(params: {
    projectId: string;
    sourceKey: string;
    sourceRef: string;
    name: string;
    summary: string;
    descriptionMd?: string;
    category?: string;
    tags?: string[];
    applicableContexts?: string[];
    avoidContexts?: string[];
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('create_story_motif_proposal', {
      p_project_id: params.projectId,
      p_source_key: params.sourceKey,
      p_source_ref: params.sourceRef,
      p_name: params.name,
      p_summary: params.summary,
      p_description_md: params.descriptionMd ?? '',
      p_category: params.category ?? 'GENERAL',
      p_tags: params.tags ?? [],
      p_applicable_contexts: params.applicableContexts ?? [],
      p_avoid_contexts: params.avoidContexts ?? [],
      p_created_by_id: 'ltthiendao',
    });
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async createProjectMotif(params: {
    projectId: string;
    sourceKey: string;
    sourceRef: string;
    name: string;
    summary: string;
    descriptionMd?: string;
    category?: string;
    tags?: string[];
    applicableContexts?: string[];
    avoidContexts?: string[];
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('create_project_motif', {
      p_project_id: params.projectId,
      p_source_key: params.sourceKey,
      p_source_ref: params.sourceRef,
      p_name: params.name,
      p_summary: params.summary,
      p_description_md: params.descriptionMd ?? '',
      p_category: params.category ?? 'GENERAL',
      p_tags: params.tags ?? [],
      p_applicable_contexts: params.applicableContexts ?? [],
      p_avoid_contexts: params.avoidContexts ?? [],
    });
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async listOutlineUpdateWarnings(
    projectId: string,
    outlineId: string,
    versionId: string,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_outline_update_warnings')
      .select('id,warning_code,source_kind,source_document_id,last_detected_at')
      .eq('project_id', projectId)
      .eq('outline_document_id', outlineId)
      .eq('outline_version_id', versionId)
      .eq('status', 'OPEN')
      .order('last_detected_at', { ascending: false })
      .limit(30);
    if (error) throw mapStoryDatabaseError(error);
    return data ?? [];
  }

  async listOutlineCanonRemaps(outlineVersionId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc(
      'story_outline_effective_graph_refs',
      {
        p_outline_version_id: outlineVersionId,
      },
    );
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []).filter(
      (item: { verification: string }) => item.verification !== 'DIRECT',
    );
  }

  async listDocumentVersions(documentId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_document_versions')
      .select(
        'id,document_id,version_number,version_kind,status,content_md,content_json,base_version_id,knowledge_version,created_by_type,created_by_id,change_summary,created_at,reviewed_by,reviewed_at',
      )
      .eq('document_id', documentId)
      .order('version_number', { ascending: false });
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as DocumentVersionRow[];
  }

  async listEntityVersions(entityId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_entity_versions')
      .select(
        'id,entity_id,version_number,status,data_json,content_md,base_version_id,knowledge_version,created_by_type,created_by_id,created_at,reviewed_by,reviewed_at',
      )
      .eq('entity_id', entityId)
      .order('version_number', { ascending: false });
    if (error) throw mapStoryDatabaseError(error);
    return (data ?? []) as EntityVersionRow[];
  }
}
