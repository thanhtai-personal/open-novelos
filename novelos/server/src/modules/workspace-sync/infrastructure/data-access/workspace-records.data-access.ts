import { Injectable } from '@nestjs/common';
import { chooseChapterEditorVersion } from '@server/root/modules/story-workflow/chapter-editor-selection.policy';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';
import {
  WorkspaceRecordVersionsDataAccess,
  type DocumentSyncVersionRow,
  type EntitySyncVersionRow,
} from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-versions.data-access';

type DocumentRow = {
  id: string;
  sync_id: string;
  sync_revision: number;
  sync_deleted_at: string | null;
  document_type: string;
  slug: string;
  title: string;
  current_active_version_id: string | null;
  current_raw_version_id: string | null;
  current_edit_version_id: string | null;
  current_author_view_version_id?: string | null;
  current_public_version_id?: string | null;
  current_approved_version_id: string | null;
  metadata_json: Record<string, unknown> | null;
};

type EntityRow = {
  id: string;
  sync_id: string;
  sync_revision: number;
  sync_deleted_at: string | null;
  entity_type: string;
  canonical_name: string;
  slug: string;
  active_version_id: string | null;
  metadata_json: Record<string, unknown> | null;
};

type DocumentRecordWithVersion = {
  record: DocumentRow;
  version: DocumentSyncVersionRow | null;
  rawVersion?: DocumentSyncVersionRow | null;
  approvedVersion?: DocumentSyncVersionRow | null;
};

type EntityRecordWithVersion = {
  record: EntityRow;
  version: EntitySyncVersionRow | null;
};

@Injectable()
export class WorkspaceRecordsDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly versions: WorkspaceRecordVersionsDataAccess,
  ) {}

  async listDocuments(projectId: string, documentType?: string) {
    const client = this.supabase.createServiceRoleClient();
    const documents: DocumentRow[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = client
        .from('story_documents')
        .select(
          'id,sync_id,sync_revision,sync_deleted_at,document_type,slug,title,current_active_version_id,current_raw_version_id,current_edit_version_id,current_approved_version_id,current_public_version_id,current_author_view_version_id,metadata_json',
        )
        .eq('project_id', projectId);
      if (documentType) query = query.eq('document_type', documentType);
      const result = await query.range(offset, offset + 499);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const page = (result.data ?? []) as DocumentRow[];
      documents.push(...page);
      if (page.length < 500) break;
    }

    const versions = await this.versions.documents(
      documents
        .filter((row) => !row.sync_deleted_at)
        .map((row) => ({
          id: row.id,
          document_type: row.document_type,
          current_active_version_id: row.current_active_version_id,
          current_author_view_version_id: row.current_author_view_version_id,
          current_edit_version_id: row.current_edit_version_id,
          current_public_version_id: row.current_public_version_id,
          current_raw_version_id: row.current_raw_version_id,
          current_approved_version_id: row.current_approved_version_id,
        })),
    );
    return documents.flatMap<DocumentRecordWithVersion>((document) => {
      if (document.sync_deleted_at)
        return [{ record: document, version: null }];
      const candidates = versions.get(document.id) ?? [];
      const active = candidates.find(
        (version) =>
          version.id === document.current_active_version_id &&
          ['APPROVED', 'PUBLISHED'].includes(version.status),
      );
      const approved =
        document.document_type === 'CHAPTER'
          ? candidates.find(
              (version) =>
                version.id === document.current_approved_version_id &&
                version.version_kind === 'APPROVED' &&
                version.status === 'APPROVED',
            )
          : undefined;
      // An author Working/Approved active version is the sync record's
      // selected manuscript; editor-branch selection is only the fallback
      // when no such active version exists (e.g. RAW-only chapters).
      const selected =
        document.document_type === 'CHAPTER'
          ? (active ?? chooseChapterEditorVersion(document, candidates))
          : active;
      const raw =
        document.document_type === 'CHAPTER'
          ? candidates.find(
              (version) =>
                version.id === document.current_raw_version_id &&
                version.version_kind === 'RAW' &&
                version.status === 'RAW',
            )
          : undefined;
      return selected
        ? [
            {
              record: document,
              version: selected,
              rawVersion: raw?.id !== selected.id ? (raw ?? null) : null,
              approvedVersion:
                approved?.id !== selected.id ? (approved ?? null) : null,
            },
          ]
        : [];
    });
  }

  // Planned chapter owners are visible only while their approved chapter map
  // still refines a current ARC. Historical maps must not populate CURRENT.
  // The owner UUIDs are produced by the server's current-map selection policy.
  // An empty list intentionally allows CHAPTER manuscripts but no plans.
  private timelineOwnerFilter(planOwnerIds: readonly string[]): string {
    const allowed = planOwnerIds.filter((id) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      ),
    );
    return allowed.length
      ? `document_type.eq.CHAPTER,id.in.(${allowed.join(',')})`
      : 'document_type.eq.CHAPTER';
  }

  // Keyset query returns only owner metadata. Chapter prose and version bodies
  // are intentionally excluded from the timeline navigation path.
  async listTimelineChapterPage(
    projectId: string,
    before: number | null,
    limit: number,
    currentPlanOwnerIds: string[] = [],
  ) {
    const client = this.supabase.createServiceRoleClient();
    const grouped = new Map<number, DocumentRow[]>();
    let offset = 0;
    const batchSize = 120;
    let exhausted = false;
    while (grouped.size <= limit && !exhausted) {
      let query = client
        .from('story_documents')
        .select(
          'id,sync_id,sync_revision,sync_deleted_at,document_type,slug,title,current_active_version_id,current_raw_version_id,current_edit_version_id,current_approved_version_id,current_public_version_id,current_author_view_version_id,metadata_json,timeline_chapter_number',
        )
        .eq('project_id', projectId)
        .in('document_type', ['CHAPTER', 'CHAPTER_OUTLINE'])
        .or(this.timelineOwnerFilter(currentPlanOwnerIds))
        .is('sync_deleted_at', null)
        .not('timeline_chapter_number', 'is', null)
        .order('timeline_chapter_number', { ascending: false })
        .order('id', { ascending: true })
        .range(offset, offset + batchSize - 1);
      if (before !== null) query = query.lt('timeline_chapter_number', before);
      const result = await query;
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const rows = (result.data ?? []) as (DocumentRow & {
        timeline_chapter_number: number;
      })[];
      for (const row of rows) {
        const chapter = Number(row.timeline_chapter_number);
        if (!Number.isInteger(chapter) || chapter <= 0) continue;
        if (!grouped.has(chapter)) grouped.set(chapter, []);
        grouped.get(chapter)!.push(row);
      }
      offset += rows.length;
      exhausted = rows.length < batchSize;
    }
    const chapters = [...grouped.entries()]
      .slice(0, limit)
      .map(([chapter, owners]) => ({ chapter, owners }));
    const nextBeforeChapter =
      grouped.size > limit
        ? (chapters[chapters.length - 1]?.chapter ?? null)
        : null;
    return { chapters, nextBeforeChapter };
  }

  async timelineChapterOwners(
    projectId: string,
    chapter: number,
    currentPlanOwnerIds: string[] = [],
  ) {
    const client = this.supabase.createServiceRoleClient();
    const result = await client
      .from('story_documents')
      .select(
        'id,sync_id,sync_revision,sync_deleted_at,document_type,slug,title,current_active_version_id,current_raw_version_id,current_edit_version_id,current_approved_version_id,current_public_version_id,current_author_view_version_id,metadata_json',
      )
      .eq('project_id', projectId)
      .in('document_type', ['CHAPTER', 'CHAPTER_OUTLINE'])
      .or(this.timelineOwnerFilter(currentPlanOwnerIds))
      .is('sync_deleted_at', null)
      .eq('timeline_chapter_number', chapter);
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return (result.data ?? []) as DocumentRow[];
  }

  async latestTimelineWrittenChapter(projectId: string): Promise<number> {
    const client = this.supabase.createServiceRoleClient();
    const result = await client
      .from('story_documents')
      .select('timeline_chapter_number')
      .eq('project_id', projectId)
      .eq('document_type', 'CHAPTER')
      .is('sync_deleted_at', null)
      .not('timeline_chapter_number', 'is', null)
      .or(
        'current_author_view_version_id.not.is.null,current_active_version_id.not.is.null,current_raw_version_id.not.is.null,current_edit_version_id.not.is.null,current_approved_version_id.not.is.null,current_public_version_id.not.is.null',
      )
      .order('timeline_chapter_number', { ascending: false })
      .limit(1);
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return Number(result.data?.[0]?.timeline_chapter_number ?? 0);
  }

  async timelineVersions(owners: DocumentRow[]) {
    const client = this.supabase.createServiceRoleClient();
    const ids = [
      ...new Set(
        owners
          .flatMap((row) => [
            row.current_author_view_version_id,
            row.current_active_version_id,
            row.current_approved_version_id,
            row.current_raw_version_id,
            row.current_edit_version_id,
            row.current_public_version_id,
          ])
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const versions = new Map<
      string,
      {
        id: string;
        status: string;
        version_kind: string;
        version_number: number;
        document_id: string;
        created_by_type: string;
        content_json?: Record<string, unknown> | null;
      }
    >();
    for (let start = 0; start < ids.length; start += 100) {
      const result = await client
        .from('story_document_versions')
        .select(
          'id,status,version_kind,version_number,document_id,created_by_type',
        )
        .in('id', ids.slice(start, start + 100));
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      for (const row of result.data ?? []) versions.set(row.id, row);
    }
    // If no editor Active or reader Public is selected, resolve the newest
    // RAW from the complete owner version group. Never substitute a newer EDIT.
    const rawFallbackOwners = owners.filter(
      (owner) =>
        owner.document_type === 'CHAPTER' &&
        !owner.current_author_view_version_id &&
        !owner.current_public_version_id,
    );
    for (let start = 0; start < rawFallbackOwners.length; start += 100) {
      const ownerIds = rawFallbackOwners
        .slice(start, start + 100)
        .map((owner) => owner.id);
      const latestRaw = await client
        .from('story_document_versions')
        .select(
          'id,status,version_kind,version_number,document_id,created_by_type',
        )
        .in('document_id', ownerIds)
        .eq('version_kind', 'RAW')
        .eq('status', 'RAW')
        .order('version_number', { ascending: false });
      if (latestRaw.error) throw workspaceSyncDatabaseError(latestRaw.error);
      const seen = new Set<string>();
      for (const row of latestRaw.data ?? []) {
        if (seen.has(row.document_id)) continue;
        seen.add(row.document_id);
        versions.set(row.id, row);
      }
    }
    return versions;
  }

  async timelineCheckpoint(
    projectId: string,
    chapter: number | null = null,
    numbers: number[] | null = null,
  ): Promise<Record<string, unknown>> {
    const client = this.supabase.createServiceRoleClient();
    const result = await client.rpc('novelos_cloud_timeline_checkpoint', {
      p_project_id: projectId,
      p_chapter: chapter,
      p_numbers: numbers,
    });
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return result.data &&
      typeof result.data === 'object' &&
      !Array.isArray(result.data)
      ? (result.data as Record<string, unknown>)
      : { chapters: [] };
  }

  async timelineFirstInvalidChapter(projectId: string): Promise<number> {
    const client = this.supabase.createServiceRoleClient();
    const result = await client.rpc('novelos_cloud_timeline_first_invalid', {
      p_project_id: projectId,
    });
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return result.data === null || result.data === undefined
      ? Infinity
      : Number(result.data);
  }

  async timelineChapterSourceHash(versionId: string): Promise<string> {
    const client = this.supabase.createServiceRoleClient();
    const result = await client
      .from('story_document_versions')
      .select('content_json')
      .eq('id', versionId)
      .maybeSingle();
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    const value = result.data?.content_json?.timelineSourceHash;
    return typeof value === 'string' ? value : '';
  }

  async timelineProjectData(
    projectId: string,
    subtype: string,
  ): Promise<Record<string, unknown> | null> {
    const client = this.supabase.createServiceRoleClient();
    const owner = await client
      .from('story_documents')
      .select('current_active_version_id')
      .eq('project_id', projectId)
      .eq('document_type', `NOVEL_OS_DATA:${subtype}`)
      .is('sync_deleted_at', null)
      .maybeSingle();
    if (owner.error) throw workspaceSyncDatabaseError(owner.error);
    if (!owner.data?.current_active_version_id) return null;
    const version = await client
      .from('story_document_versions')
      .select('content_json')
      .eq('id', owner.data.current_active_version_id)
      .maybeSingle();
    if (version.error) throw workspaceSyncDatabaseError(version.error);
    return version.data?.content_json ?? null;
  }

  async timelineCharacterProfiles(
    projectId: string,
    ids: string[],
    paths: string[] = [],
  ) {
    if (!ids.length && !paths.length) return [];
    const client = this.supabase.createServiceRoleClient();
    const docRows = [];
    const entityRows = [];
    if (ids.length) {
      const [docs, entities] = await Promise.all([
        client
          .from('story_documents')
          .select('id,sync_id,title,metadata_json')
          .eq('project_id', projectId)
          .eq('document_type', 'CHARACTER_REFERENCE')
          .is('sync_deleted_at', null)
          .in('id', ids),
        client
          .from('story_entities')
          .select('id,sync_id,canonical_name,metadata_json')
          .eq('project_id', projectId)
          .in('entity_type', ['CHARACTER', 'CHARACTER_REFERENCE'])
          .is('sync_deleted_at', null)
          .in('id', ids),
      ]);
      if (docs.error) throw workspaceSyncDatabaseError(docs.error);
      if (entities.error) throw workspaceSyncDatabaseError(entities.error);
      docRows.push(...(docs.data ?? []));
      entityRows.push(...(entities.data ?? []));
    }
    if (paths.length) {
      const [docs, entities] = await Promise.all([
        client
          .from('story_documents')
          .select('id,sync_id,title,metadata_json')
          .eq('project_id', projectId)
          .eq('document_type', 'CHARACTER_REFERENCE')
          .is('sync_deleted_at', null)
          .in('metadata_json->>sourcePath', paths),
        client
          .from('story_entities')
          .select('id,sync_id,canonical_name,metadata_json')
          .eq('project_id', projectId)
          .in('entity_type', ['CHARACTER', 'CHARACTER_REFERENCE'])
          .is('sync_deleted_at', null)
          .in('metadata_json->>sourcePath', paths),
      ]);
      if (docs.error) throw workspaceSyncDatabaseError(docs.error);
      if (entities.error) throw workspaceSyncDatabaseError(entities.error);
      docRows.push(...(docs.data ?? []));
      entityRows.push(...(entities.data ?? []));
    }
    const profiles = [
      ...docRows.map((row) => ({
        id: row.id,
        syncId: row.sync_id,
        title: row.title,
        sourceRef:
          typeof row.metadata_json?.sourcePath === 'string'
            ? row.metadata_json.sourcePath
            : '',
      })),
      ...entityRows.map((row) => ({
        id: row.id,
        syncId: row.sync_id,
        title: row.canonical_name,
        sourceRef:
          typeof row.metadata_json?.sourcePath === 'string'
            ? row.metadata_json.sourcePath
            : '',
      })),
    ];
    return [
      ...new Map(profiles.map((profile) => [profile.id, profile])).values(),
    ];
  }

  async listEntities(projectId: string) {
    const client = this.supabase.createServiceRoleClient();
    const entities: EntityRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await client
        .from('story_entities')
        .select(
          'id,sync_id,sync_revision,sync_deleted_at,entity_type,canonical_name,slug,active_version_id,metadata_json',
        )
        .eq('project_id', projectId)
        .range(offset, offset + 499);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const page = (result.data ?? []) as EntityRow[];
      entities.push(...page);
      if (page.length < 500) break;
    }

    const versions = await this.versions.entities(
      entities
        .filter((row) => !row.sync_deleted_at)
        .map((row) => ({
          id: row.id,
          active_version_id: row.active_version_id,
        })),
    );
    return entities.flatMap<EntityRecordWithVersion>((entity) => {
      if (entity.sync_deleted_at) return [{ record: entity, version: null }];
      const candidates = versions.get(entity.id) ?? [];
      const selected = candidates.find(
        (version) =>
          version.id === entity.active_version_id &&
          ['APPROVED', 'PUBLISHED'].includes(version.status),
      );
      return selected ? [{ record: entity, version: selected }] : [];
    });
  }

  async syncDocument(input: {
    projectId: string;
    authorId: string;
    syncId: string;
    subtype: string;
    title: string;
    sourceRef: string;
    sourceStatus: string;
    contentMd: string;
    contentJson: Record<string, unknown> | null;
    expectedRevision?: number;
    upgradeVersion?: boolean;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const params = {
      p_project_id: input.projectId,
      p_author_id: input.authorId,
      p_sync_id: input.syncId,
      p_document_type: input.subtype,
      p_slug: syncSlug(input.title, input.syncId),
      p_title: input.title,
      p_source_ref: input.sourceRef,
      p_source_status: input.sourceStatus,
      p_content_md: input.contentMd,
      p_content_json: input.contentJson,
      p_expected_revision: input.expectedRevision ?? null,
    };
    const result = await client.rpc(
      input.upgradeVersion
        ? 'create_story_document_version_from_author'
        : 'sync_story_document_from_author',
      params,
    );
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return result.data as Record<string, unknown>;
  }

  async syncEntity(input: {
    projectId: string;
    authorId: string;
    syncId: string;
    subtype: string;
    title: string;
    sourceRef: string;
    sourceStatus: string;
    contentMd: string;
    contentJson: Record<string, unknown> | null;
    expectedRevision?: number;
    upgradeVersion?: boolean;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const rpc = input.upgradeVersion
      ? 'create_story_entity_version_from_author'
      : 'sync_story_entity_from_author';
    const entityParams = {
      p_project_id: input.projectId,
      p_author_id: input.authorId,
      p_sync_id: input.syncId,
      p_entity_type: input.subtype,
      p_slug: syncSlug(input.title, input.syncId),
      p_title: input.title,
      p_source_ref: input.sourceRef,
      p_source_status: input.sourceStatus,
      p_content_md: input.contentMd,
      p_data_json: input.contentJson ?? {},
      p_expected_revision: input.expectedRevision ?? null,
    };
    const { data, error } = await client.rpc(rpc, entityParams);
    if (error) throw workspaceSyncDatabaseError(error);
    return data as Record<string, unknown>;
  }

  async markDeleted(input: {
    projectId: string;
    authorId: string;
    recordType: string;
    syncId: string;
    expectedRevision?: number;
  }) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('mark_story_sync_record_deleted', {
      p_project_id: input.projectId,
      p_author_id: input.authorId,
      p_record_type: input.recordType,
      p_sync_id: input.syncId,
      p_expected_revision: input.expectedRevision ?? null,
    });
    if (error) throw workspaceSyncDatabaseError(error);
    return data as Record<string, unknown>;
  }
}

function syncSlug(title: string, syncId: string): string {
  const normalized = title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 120);
  return `${normalized || 'record'}-${syncId.slice(0, 8)}`;
}
