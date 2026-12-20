import { Injectable } from '@nestjs/common';
import { chapterEditorCandidates } from '@server/root/modules/story-workflow/chapter-editor-selection.policy';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';
import {
  fallbackSourceRef,
  serializeSkillMarkdown,
  withHash,
  type CloudRecord,
} from '@server/root/modules/workspace-sync/workspace-sync-record.util';

export type BrowseRecordType =
  | 'DOCUMENT'
  | 'PROJECT_DATA'
  | 'ENTITY'
  | 'IDEA'
  | 'MOTIF'
  | 'SKILL';
export type BrowseRecordBranch =
  | 'CURRENT'
  | 'WORKING'
  | 'RAW'
  | 'EDIT'
  | 'APPROVED'
  | 'PUBLIC';

type JsonRow = Record<string, unknown>;

export type RecordBrowseInput = {
  projectId: string;
  recordType: BrowseRecordType;
  subtype?: string;
  status?: string;
  tag?: string;
  sceneType?: string;
  query?: string;
  limit: number;
  cursor: string | null;
  sort?: 'chapter-asc' | 'chapter-desc';
  branch?: 'RAW';
  includeTotal?: boolean;
};

export type ResourceExplorerPageInput = {
  projectId: string;
  ownerUserId: string;
  view: 'source' | 'style' | 'worldHistory' | 'library' | 'referencePicker';
  page: number;
  pageSize: number;
  query?: string;
  recordType?: BrowseRecordType;
  category?: string;
  status?: string;
  tag?: string;
  format?: string;
  scope?: 'GLOBAL' | 'AUTHOR' | 'PROJECT';
  selectedSyncId?: string;
  group: 'none' | 'type' | 'category' | 'status';
  sort: 'default' | 'title-asc' | 'title-desc' | 'updated-desc';
};

export type RecordReadInput = {
  projectId: string;
  ownerUserId?: string;
  recordType: BrowseRecordType;
  syncId: string;
  branch: BrowseRecordBranch;
  versionId?: string;
};

const BROWSE_CONFIG = {
  DOCUMENT: {
    table: 'story_documents',
    columns:
      'id,sync_id,sync_revision,document_type,slug,title,current_active_version_id,current_raw_version_id,current_edit_version_id,current_public_version_id,current_author_view_version_id,current_approved_version_id,timeline_chapter_number,metadata_json,updated_at,source_path:metadata_json->>sourcePath,source_lifecycle:metadata_json->>sourceLifecycle',
    title: 'title',
    subtype: 'document_type',
    status: 'metadata_json->>sourceLifecycle',
    cursor: 'sync_id',
  },
  PROJECT_DATA: {
    table: 'story_documents',
    columns:
      'id,sync_id,sync_revision,document_type,slug,title,current_active_version_id,metadata_json,updated_at,source_path:metadata_json->>sourcePath,source_lifecycle:metadata_json->>sourceLifecycle',
    title: 'title',
    subtype: 'document_type',
    status: 'metadata_json->>sourceLifecycle',
    cursor: 'sync_id',
  },
  ENTITY: {
    table: 'story_entities',
    columns:
      'id,sync_id,sync_revision,entity_type,canonical_name,slug,active_version_id,metadata_json,updated_at,source_path:metadata_json->>sourcePath,source_lifecycle:metadata_json->>sourceLifecycle',
    title: 'canonical_name',
    subtype: 'entity_type',
    status: 'metadata_json->>sourceLifecycle',
    cursor: 'sync_id',
  },
  IDEA: {
    table: 'story_ideas',
    columns:
      'id,sync_id,sync_revision,source_key,title,summary,status,creative_scope,tags,source_ref,updated_at,metadata_json',
    title: 'title',
    subtype: 'creative_scope',
    status: 'status',
    cursor: 'sync_id',
  },
  MOTIF: {
    table: 'story_motifs',
    columns:
      'id,project_id,sync_id,sync_revision,source_key,name,summary,category,status,tags,applicable_contexts,source_ref,updated_at',
    title: 'name',
    subtype: 'category',
    status: 'status',
    cursor: 'sync_id',
  },
  SKILL: {
    // Each stored skill revision is an independently addressable version.
    // The id cursor is unique even when several versions share one sync_id.
    table: 'story_skills',
    columns:
      'id,project_id,sync_id,sync_revision,slug,name,description,category,status,version,tags,source_ref,updated_at',
    title: 'name',
    subtype: 'category',
    status: 'status',
    cursor: 'id',
  },
} as const;

@Injectable()
export class WorkspaceRecordBrowseDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async list(input: RecordBrowseInput) {
    const config = BROWSE_CONFIG[input.recordType];
    const client = this.supabase.createServiceRoleClient();
    const styleGuide =
      input.recordType === 'DOCUMENT' && input.subtype === 'STYLE_GUIDE';
    // Widen dynamic table/column names to avoid exponential Supabase union inference.
    const table: string = styleGuide
      ? 'novelos_style_guide_browse'
      : config.table;
    const columns: string = styleGuide
      ? config.columns + ',scene_type,facets,use_when'
      : config.columns;
    const filteredQuery = (projection: string, count = false) => {
      let filtered = client
        .from(table)
        .select(projection, count ? { head: true, count: 'exact' } : undefined)
        .eq('project_id', input.projectId)
        .is('sync_deleted_at', null);

      if (input.recordType === 'DOCUMENT') {
        filtered = filtered.not('document_type', 'like', 'NOVEL_OS_DATA:%');
        if (input.branch === 'RAW')
          filtered = filtered.not('current_raw_version_id', 'is', null);
      } else if (input.recordType === 'PROJECT_DATA') {
        filtered = input.subtype
          ? filtered.eq('document_type', 'NOVEL_OS_DATA:' + input.subtype)
          : filtered.like('document_type', 'NOVEL_OS_DATA:%');
      }
      if (
        input.subtype &&
        input.recordType !== 'PROJECT_DATA' &&
        input.recordType !== 'IDEA'
      ) {
        filtered = filtered.eq(config.subtype, input.subtype);
      } else if (input.subtype && input.recordType === 'IDEA') {
        filtered = filtered.eq('creative_scope', input.subtype);
      }
      if (input.recordType === 'DOCUMENT' && input.subtype === 'CHAPTER') {
        // Exclude legacy README entries before pagination and counting.
        filtered = filtered.or(
          'metadata_json->>sourcePath.is.null,metadata_json->>sourcePath.not.ilike.%/README.md',
        );
      }
      if (input.recordType === 'SKILL' && !input.status)
        filtered = filtered.eq('status', 'ACTIVE');
      if (input.status) filtered = filtered.eq(config.status, input.status);
      if (styleGuide && input.sceneType)
        filtered = filtered.eq('scene_type', input.sceneType);
      if (input.tag) {
        filtered =
          input.recordType === 'DOCUMENT' ||
          input.recordType === 'PROJECT_DATA' ||
          input.recordType === 'ENTITY'
            ? filtered.contains('metadata_json', { tags: [input.tag] })
            : filtered.contains('tags', [input.tag]);
      }
      if (input.query) {
        const term = escapeLike(
          input.query.replace(/[^\p{L}\p{N}\s._/-]/gu, ' '),
        ).trim();
        if (
          term &&
          ['DOCUMENT', 'PROJECT_DATA', 'ENTITY'].includes(input.recordType)
        ) {
          filtered = filtered.or(
            `${config.title}.ilike.%${term}%,metadata_json->>sourcePath.ilike.%${term}%,metadata_json->>tags.ilike.%${term}%${styleGuide ? `,search_text.ilike.%${term}%` : ''}`,
          );
        } else if (term) {
          filtered = filtered.ilike(config.title, '%' + term + '%');
        }
      }
      return filtered;
    };
    let query = filteredQuery(columns);
    const countQuery = input.includeTotal ? filteredQuery('id', true) : null;
    if (input.sort) {
      const ascending = input.sort === 'chapter-asc';
      if (input.cursor) {
        const [chapterText, id] = input.cursor.split(':');
        if (chapterText === 'x') {
          query = query.is('timeline_chapter_number', null).gt('sync_id', id);
        } else {
          const chapter = Number(chapterText);
          query = query.or(
            `timeline_chapter_number.${ascending ? 'gt' : 'lt'}.${chapter},and(timeline_chapter_number.eq.${chapter},sync_id.gt.${id}),timeline_chapter_number.is.null`,
          );
        }
      }
      query = query
        .order('timeline_chapter_number', { ascending, nullsFirst: false })
        .order('sync_id', { ascending: true });
    } else {
      if (input.cursor) query = query.gt(config.cursor, input.cursor);
      query = query.order(config.cursor, { ascending: true });
    }

    const [result, countResult] = await Promise.all([
      query.limit(input.limit + 1),
      countQuery,
    ]);
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    if (countResult?.error) throw workspaceSyncDatabaseError(countResult.error);
    const rows = (result.data ?? []) as unknown as JsonRow[];
    const page = rows.slice(0, input.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) =>
        this.summary(input.recordType, row, input.branch),
      ),
      nextCursor:
        rows.length > input.limit && last
          ? input.sort
            ? `${last.timeline_chapter_number == null ? 'x' : Number(last.timeline_chapter_number)}:${text(last.sync_id)}`
            : text(last[config.cursor])
          : null,
      ...(countResult ? { totalCount: countResult.count ?? 0 } : {}),
    };
  }

  /**
   * Source browser index: all *summaries* only, no body/version JSON or hashing.
   * This deliberately preserves cross-family navigation from graph/timeline.
   */
  async activeRecordIndex(projectId: string, ownerUserId?: string) {
    const types: BrowseRecordType[] = [
      'DOCUMENT',
      'PROJECT_DATA',
      'ENTITY',
      'IDEA',
      'SKILL',
    ];
    const byType = await Promise.all(
      types.map(async (recordType) => {
        const items: Array<
          ReturnType<WorkspaceRecordBrowseDataAccess['summary']>
        > = [];
        let cursor: string | null = null;
        do {
          const page = await this.list({
            projectId,
            recordType,
            limit: 500,
            cursor,
          });
          items.push(...page.items);
          if (items.length > 20_000)
            throw new Error('RECORD_INDEX_TOO_LARGE_USE_PAGINATION');
          cursor = page.nextCursor;
        } while (cursor);
        return items.filter(
          (record) =>
            (recordType !== 'DOCUMENT' &&
              recordType !== 'PROJECT_DATA' &&
              recordType !== 'ENTITY') ||
            Boolean(record.versionId),
        );
      }),
    );
    const motifs = ownerUserId
      ? await this.visibleMotifs(projectId, ownerUserId)
      : [];
    return {
      items: [...byType.flat(), ...motifs],
      nextCursor: null as string | null,
    };
  }

  async resourceExplorerPage(input: ResourceExplorerPageInput) {
    const client = this.supabase.createServiceRoleClient();
    const result = await client.rpc('novelos_resource_explorer_page', {
      p_project_id: input.projectId,
      p_owner_id: input.ownerUserId,
      p_view: input.view,
      p_page: input.page,
      p_page_size: input.pageSize,
      p_query: input.query ?? null,
      p_record_type: input.recordType ?? null,
      p_category: input.category ?? null,
      p_status: input.status ?? null,
      p_tag: input.tag ?? null,
      p_format: input.format ?? null,
      p_scope: input.scope ?? null,
      p_group: input.group,
      p_sort: input.sort,
      p_selected_sync_id: input.selectedSyncId ?? null,
    });
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    const value = object(result.data);
    const rows = Array.isArray(value.rows) ? (value.rows as JsonRow[]) : [];
    const items = rows.map((row) =>
      this.summary(row.record_type as BrowseRecordType, row),
    );
    return {
      items,
      totalCount: Number(value.total ?? 0),
      selectedPage:
        value.selectedPage == null ? null : Number(value.selectedPage),
      facetCounts: value.facetCounts ?? undefined,
      nextCursor: null as string | null,
    };
  }

  private async visibleMotifs(projectId: string, ownerUserId: string) {
    const client = this.supabase.createServiceRoleClient();
    const items: Array<ReturnType<WorkspaceRecordBrowseDataAccess['summary']>> =
      [];
    for (let page = 1; ; page += 1) {
      const result = await client.rpc('novelos_mcp_page_motifs', {
        p_project_id: projectId,
        p_owner_id: ownerUserId,
        p_page: page,
        p_page_size: 50,
      });
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const value = object(result.data);
      const rows = Array.isArray(value.rows) ? (value.rows as JsonRow[]) : [];
      items.push(...rows.map((row) => this.summary('MOTIF', row)));
      if (rows.length < 50) return items;
      if (items.length > 20_000)
        throw new Error('RECORD_INDEX_TOO_LARGE_USE_PAGINATION');
    }
  }

  async countActiveByType(projectId: string) {
    const client = this.supabase.createServiceRoleClient();
    const families: Array<{
      recordType: BrowseRecordType;
      table: string;
      partition?: 'document' | 'project-data';
    }> = [
      {
        recordType: 'DOCUMENT',
        table: 'story_documents',
        partition: 'document',
      },
      {
        recordType: 'PROJECT_DATA',
        table: 'story_documents',
        partition: 'project-data',
      },
      { recordType: 'ENTITY', table: 'story_entities' },
      { recordType: 'IDEA', table: 'story_ideas' },
      { recordType: 'MOTIF', table: 'story_motifs' },
      { recordType: 'SKILL', table: 'story_skills' },
    ];
    const groups = await Promise.all(
      families.map(async ({ recordType, table, partition }) => {
        let query = client
          .from(table)
          .select('id', { head: true, count: 'exact' })
          .eq('project_id', projectId)
          .is('sync_deleted_at', null);
        if (partition === 'document')
          query = query.not('document_type', 'like', 'NOVEL_OS_DATA:%');
        if (partition === 'project-data')
          query = query.like('document_type', 'NOVEL_OS_DATA:%');
        if (recordType === 'SKILL') query = query.eq('status', 'ACTIVE');
        const result = await query;
        if (result.error) throw workspaceSyncDatabaseError(result.error);
        return { recordType, count: result.count ?? 0 };
      }),
    );
    return {
      totalRecords: groups.reduce((sum, group) => sum + group.count, 0),
      groups,
    };
  }

  /** Resolve only an owned document identity by its canonical source path. */
  async findDocumentBySource(projectId: string, sourceRef: string) {
    const client = this.supabase.createServiceRoleClient();
    const result = await client
      .from('story_documents')
      .select('id,sync_id,title')
      .eq('project_id', projectId)
      .eq('metadata_json->>sourcePath', sourceRef)
      .not('document_type', 'like', 'NOVEL_OS_DATA:%')
      .is('sync_deleted_at', null)
      .maybeSingle();
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    const row = result.data as {
      id: string;
      sync_id: string;
      title: string;
    } | null;
    return row
      ? {
          recordType: 'DOCUMENT' as const,
          cloudId: row.id,
          syncId: row.sync_id,
          title: row.title,
          sourceRef,
        }
      : null;
  }

  async read(input: RecordReadInput): Promise<CloudRecord | null> {
    if (
      input.recordType === 'DOCUMENT' ||
      input.recordType === 'PROJECT_DATA'
    ) {
      return this.readDocument(input);
    }
    if (input.recordType === 'ENTITY') return this.readEntity(input);
    return this.readResource(input);
  }

  private summary(recordType: BrowseRecordType, row: JsonRow, branch?: 'RAW') {
    const metadata = object(row.metadata_json);
    const tags = Array.isArray(row.tags)
      ? row.tags.filter((tag): tag is string => typeof tag === 'string')
      : Array.isArray(metadata.tags)
        ? metadata.tags.filter((tag): tag is string => typeof tag === 'string')
        : [];
    const documentType = text(row.document_type);
    const subtype =
      recordType === 'PROJECT_DATA'
        ? documentType.slice('NOVEL_OS_DATA:'.length)
        : recordType === 'DOCUMENT'
          ? documentType
          : recordType === 'ENTITY'
            ? text(row.entity_type)
            : recordType === 'IDEA'
              ? 'IDEA'
              : recordType === 'MOTIF'
                ? text(row.category)
                : text(row.category);
    const title = text(row.title) || text(row.canonical_name) || text(row.name);
    const slug = text(row.slug) || text(row.source_key) || text(row.id);
    const sourceRef =
      text(row.source_path) ||
      text(row.source_ref) ||
      (recordType === 'SKILL'
        ? 'skills/' + slug + '/SKILL.md'
        : fallbackSourceRef(recordType, subtype, slug));
    const isChapter = recordType === 'DOCUMENT' && documentType === 'CHAPTER';
    const preferred = isChapter ? chapterEditorCandidates(row)[0] : null;
    const versionId =
      branch === 'RAW' && recordType === 'DOCUMENT'
        ? text(row.current_raw_version_id)
        : isChapter
          ? (preferred?.id ?? '')
          : recordType === 'DOCUMENT' || recordType === 'PROJECT_DATA'
            ? text(row.current_active_version_id) ||
              text(row.current_approved_version_id) ||
              text(row.current_raw_version_id)
            : recordType === 'ENTITY'
              ? text(row.active_version_id)
              : recordType === 'SKILL'
                ? text(row.id)
                : null;
    const versionKind = isChapter
      ? preferred?.id === text(row.current_author_view_version_id)
        ? 'ACTIVE'
        : preferred?.id === text(row.current_public_version_id)
          ? 'PUBLIC'
          : preferred?.id === text(row.current_edit_version_id)
            ? 'EDIT'
            : preferred?.id === text(row.current_raw_version_id)
              ? 'RAW'
              : 'LEGACY'
      : recordType === 'DOCUMENT' && !row.current_active_version_id
        ? row.current_approved_version_id
          ? 'APPROVED'
          : row.current_raw_version_id
            ? 'RAW'
            : null
        : null;
    const chapterStatus = isChapter ? (versionKind ?? 'ACTIVE') : 'ACTIVE';
    return {
      syncId: text(row.sync_id),
      cloudId: text(row.id),
      recordType,
      subtype,
      title,
      sourceRef,
      status:
        branch === 'RAW'
          ? 'RAW'
          : text(row.source_lifecycle) ||
            text(row.status) ||
            versionKind ||
            chapterStatus,
      summary:
        text(row.summary) || text(row.description) || text(metadata.summary),
      tags,
      sceneType: text(row.scene_type) || undefined,
      facets: text(row.facets) || undefined,
      useWhen: Array.isArray(row.applicable_contexts)
        ? row.applicable_contexts.filter(
            (value): value is string => typeof value === 'string',
          )
        : text(row.use_when)
          ? [text(row.use_when)]
          : Array.isArray(metadata.useWhen)
            ? metadata.useWhen.filter(
                (value): value is string => typeof value === 'string',
              )
            : text(metadata.useWhen)
              ? [text(metadata.useWhen)]
              : [],
      scope:
        recordType === 'MOTIF' || recordType === 'SKILL'
          ? text(row.resource_scope) ||
            (row.project_id == null ? 'GLOBAL' : 'PROJECT')
          : 'PROJECT',
      updatedAt: text(row.updated_at) || null,
      revision: Number(row.sync_revision ?? 0),
      versionId,
      versionKind: branch === 'RAW' ? 'RAW' : versionKind,
      versionNumber: recordType === 'SKILL' ? Number(row.version ?? 0) : null,
      chapterNumber:
        recordType === 'DOCUMENT' &&
        Number.isInteger(Number(row.timeline_chapter_number)) &&
        Number(row.timeline_chapter_number) > 0
          ? Number(row.timeline_chapter_number)
          : null,
      deleted: false,
    };
  }

  private async owner(
    table: 'story_documents' | 'story_entities',
    input: RecordReadInput,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from(table)
      .select('*')
      .eq('project_id', input.projectId)
      .eq('sync_id', input.syncId)
      .is('sync_deleted_at', null)
      .maybeSingle();
    if (error) throw workspaceSyncDatabaseError(error);
    return (data ?? null) as JsonRow | null;
  }

  private async readDocument(
    input: RecordReadInput,
  ): Promise<CloudRecord | null> {
    const owner = await this.owner('story_documents', input);
    if (!owner) return null;
    const documentType = text(owner.document_type);
    const isProjectData = documentType.startsWith('NOVEL_OS_DATA:');
    if (isProjectData !== (input.recordType === 'PROJECT_DATA')) return null;
    const isChapter = documentType === 'CHAPTER';
    const chosen = await this.documentVersion(input, owner, isChapter);
    if (!chosen) return null;
    const metadata = object(owner.metadata_json);
    const subtype = isProjectData
      ? documentType.slice('NOVEL_OS_DATA:'.length)
      : documentType;
    const chapterNumber = Number(
      owner.timeline_chapter_number ?? metadata.chapterNumber,
    );
    return withHash({
      syncId: text(owner.sync_id),
      cloudId: text(owner.id),
      recordType: input.recordType,
      subtype,
      title: text(owner.title),
      sourceRef:
        text(metadata.sourcePath) ||
        fallbackSourceRef('DOCUMENT', documentType, text(owner.slug)),
      status:
        chosen.version_kind === 'RAW'
          ? 'RAW'
          : text(metadata.sourceLifecycle) || text(chosen.status),
      contentMd: text(chosen.content_md),
      contentJson: objectOrNull(chosen.content_json),
      revision: Number(owner.sync_revision ?? 0),
      versionId: text(chosen.id),
      versionNumber: Number(chosen.version_number ?? 0),
      versionKind: storedVersionKind(chosen.version_kind),
      skillProvenanceSourceVersionId:
        text(chosen.skill_provenance_source_version_id) || null,
      ...(isChapter && Number.isSafeInteger(chapterNumber) && chapterNumber > 0
        ? { chapterNumber }
        : {}),
      deleted: false,
    });
  }

  private async documentVersion(
    input: RecordReadInput,
    owner: JsonRow,
    isChapter: boolean,
  ) {
    const active = text(owner.current_active_version_id);
    const pointer = {
      CURRENT: active,
      WORKING: active,
      RAW: isChapter ? text(owner.current_raw_version_id) : '',
      EDIT: isChapter ? text(owner.current_edit_version_id) : '',
      APPROVED: isChapter ? text(owner.current_approved_version_id) : '',
      PUBLIC: isChapter ? text(owner.current_public_version_id) : '',
    }[input.branch];
    if (input.versionId)
      return this.versionRow(
        'story_document_versions',
        'document_id',
        text(owner.id),
        input.versionId,
      );
    if (input.branch !== 'CURRENT')
      return pointer
        ? this.versionRow(
            'story_document_versions',
            'document_id',
            text(owner.id),
            pointer,
          )
        : null;
    if (
      isChapter &&
      !text(owner.current_author_view_version_id) &&
      !text(owner.current_public_version_id)
    ) {
      const raw = await this.latestRawChapterVersion(owner);
      if (raw || !active) return raw;
      // A chapter pushed from a Local workspace has only the author's WORKING
      // copy (no RAW/EDIT/PUBLIC branch). Read that exact active pointer.
      const working = await this.versionRow(
        'story_document_versions',
        'document_id',
        text(owner.id),
        active,
      );
      return working && text(working.version_kind) === 'WORKING'
        ? working
        : null;
    }
    const candidates = isChapter
      ? chapterEditorCandidates(owner)
      : [
          {
            id: active,
            kinds: ['WORKING', 'APPROVED', 'PUBLIC'],
            statuses: ['APPROVED', 'PUBLISHED'],
          },
        ];
    for (const candidate of candidates) {
      if (!candidate.id) continue;
      const row = await this.versionRow(
        'story_document_versions',
        'document_id',
        text(owner.id),
        candidate.id,
      );
      if (
        row &&
        candidate.kinds.includes(text(row.version_kind)) &&
        candidate.statuses.includes(text(row.status))
      )
        return row;
    }
    return null;
  }

  private async latestRawChapterVersion(
    owner: JsonRow,
  ): Promise<JsonRow | null> {
    const result = await this.supabase
      .createServiceRoleClient()
      .from('story_document_versions')
      .select(
        'id,version_number,version_kind,status,content_md,content_json,skill_provenance_source_version_id',
      )
      .eq('document_id', text(owner.id))
      .eq('version_kind', 'RAW')
      .eq('status', 'RAW')
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return (result.data ?? null) as JsonRow | null;
  }

  private async readEntity(
    input: RecordReadInput,
  ): Promise<CloudRecord | null> {
    const owner = await this.owner('story_entities', input);
    if (!owner) return null;
    if (input.branch !== 'CURRENT' && input.branch !== 'WORKING') return null;
    const versionId = input.versionId || text(owner.active_version_id);
    if (!versionId) return null;
    const version = await this.versionRow(
      'story_entity_versions',
      'entity_id',
      text(owner.id),
      versionId,
    );
    if (!version) return null;
    if (
      !input.versionId &&
      !['APPROVED', 'PUBLISHED'].includes(text(version.status))
    )
      return null;
    const metadata = object(owner.metadata_json);
    const subtype = text(owner.entity_type);
    return withHash({
      syncId: text(owner.sync_id),
      cloudId: text(owner.id),
      recordType: 'ENTITY',
      subtype,
      title: text(owner.canonical_name),
      sourceRef:
        text(metadata.sourcePath) ||
        fallbackSourceRef('ENTITY', subtype, text(owner.slug)),
      status: text(metadata.sourceLifecycle) || text(version.status),
      contentMd: text(version.content_md),
      contentJson: objectOrNull(version.data_json),
      revision: Number(owner.sync_revision ?? 0),
      versionId: text(version.id),
      versionNumber: Number(version.version_number ?? 0),
      versionKind: storedVersionKind(version.version_kind),
      deleted: false,
    });
  }

  private async versionRow(
    table: 'story_document_versions' | 'story_entity_versions',
    ownerKey: string,
    ownerId: string,
    versionId: string,
  ): Promise<JsonRow | null> {
    const client = this.supabase.createServiceRoleClient();
    const result = await client
      .from(table)
      .select(
        table === 'story_document_versions'
          ? 'id,version_number,version_kind,status,content_md,content_json,skill_provenance_source_version_id'
          : 'id,version_number,version_kind,status,content_md,data_json',
      )
      .eq(ownerKey, ownerId)
      .eq('id', versionId)
      .maybeSingle();
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return (result.data ?? null) as JsonRow | null;
  }

  private async readResource(
    input: RecordReadInput,
  ): Promise<CloudRecord | null> {
    const config = BROWSE_CONFIG[input.recordType];
    const client = this.supabase.createServiceRoleClient();
    if (input.recordType === 'MOTIF') {
      const scopes: Array<{
        projectId: string | null;
        ownerUserId?: string | null;
      }> = [
        { projectId: input.projectId },
        ...(input.ownerUserId
          ? [{ projectId: null, ownerUserId: input.ownerUserId }]
          : []),
        { projectId: null, ownerUserId: null },
      ];
      for (const scope of scopes) {
        let query = client
          .from('story_motifs')
          .select('*')
          .eq('sync_id', input.syncId)
          .is('sync_deleted_at', null);
        query =
          scope.projectId === null
            ? query.is('project_id', null)
            : query.eq('project_id', scope.projectId);
        if (scope.ownerUserId !== undefined) {
          query =
            scope.ownerUserId === null
              ? query.is('owner_user_id', null)
              : query.eq('owner_user_id', scope.ownerUserId);
        }
        const result = await query.maybeSingle();
        if (result.error) throw workspaceSyncDatabaseError(result.error);
        if (result.data)
          return this.resourceRecord(input.recordType, result.data as JsonRow);
      }
      return null;
    }
    let query = client
      .from(config.table)
      .select('*')
      .eq('project_id', input.projectId)
      .eq('sync_id', input.syncId)
      .is('sync_deleted_at', null);
    if (input.recordType === 'SKILL') {
      if (input.versionId) query = query.eq('id', input.versionId);
      else
        query = query
          .eq('status', 'ACTIVE')
          .order('version', { ascending: false })
          .limit(1);
    }
    const result = await query.maybeSingle();
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    const row = (result.data ?? null) as JsonRow | null;
    if (!row) return null;
    return this.resourceRecord(input.recordType, row);
  }

  private resourceRecord(
    recordType: BrowseRecordType,
    row: JsonRow,
  ): CloudRecord {
    const subtype = recordType === 'IDEA' ? 'IDEA' : text(row.category);
    const slug = text(row.slug) || text(row.source_key) || text(row.id);
    const contentMd =
      recordType === 'IDEA'
        ? text(row.content_md)
        : recordType === 'MOTIF'
          ? text(row.description_md)
          : text(row.sync_content_md) ||
            serializeSkillMarkdown({
              name: text(row.name),
              description: text(row.description),
              instruction_md: text(row.instruction_md),
            });
    const json =
      recordType === 'IDEA'
        ? {
            ...object(row.metadata_json),
            creativeScope: text(row.creative_scope),
          }
        : recordType === 'MOTIF'
          ? { category: text(row.category) }
          : object(row.retrieval_json);
    return withHash({
      syncId: text(row.sync_id),
      cloudId: text(row.id),
      recordType,
      subtype,
      title: text(row.title) || text(row.name),
      sourceRef:
        text(row.source_ref) ||
        (recordType === 'SKILL'
          ? 'skills/' + slug + '/SKILL.md'
          : fallbackSourceRef(recordType, subtype, slug)),
      status: text(row.status),
      contentMd,
      contentJson: json,
      revision: Number(row.sync_revision ?? 0),
      ...(recordType === 'SKILL'
        ? { versionId: text(row.id), versionNumber: Number(row.version ?? 0) }
        : {}),
      deleted: false,
    });
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function objectOrNull(value: unknown): Record<string, unknown> | null {
  return value === null || value === undefined ? null : object(value);
}

// Escapes PostgREST LIKE wildcard characters so search text remains literal.
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/gu, '\\$&');
}

function storedVersionKind(value: unknown): CloudRecord['versionKind'] {
  const kind = text(value);
  if (
    kind === 'WORKING' ||
    kind === 'RELEASE' ||
    kind === 'PROPOSAL' ||
    kind === 'RAW' ||
    kind === 'EDIT' ||
    kind === 'APPROVED' ||
    kind === 'PUBLIC'
  )
    return kind;
  return undefined;
}
