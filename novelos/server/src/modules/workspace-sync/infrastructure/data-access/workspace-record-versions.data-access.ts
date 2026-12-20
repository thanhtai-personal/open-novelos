import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';

export type DocumentSyncVersionRow = {
  id: string;
  document_id: string;
  version_number: number;
  version_kind:
    | 'WORKING'
    | 'RELEASE'
    | 'PROPOSAL'
    | 'RAW'
    | 'EDIT'
    | 'APPROVED'
    | 'PUBLIC';
  status: string;
  content_md: string;
  content_json: Record<string, unknown> | null;
  skill_provenance_source_version_id?: string | null;
};

export type EntitySyncVersionRow = {
  id: string;
  entity_id: string;
  version_number: number;
  version_kind:
    | 'WORKING'
    | 'RELEASE'
    | 'PROPOSAL'
    | 'RAW'
    | 'EDIT'
    | 'APPROVED'
    | 'PUBLIC';
  status: string;
  content_md: string;
  data_json: Record<string, unknown>;
};

export type DocumentVersionPointers = {
  id: string;
  document_type?: string;
  current_active_version_id: string | null;
  current_author_view_version_id?: string | null;
  current_edit_version_id?: string | null;
  current_public_version_id?: string | null;
  current_raw_version_id: string | null;
  current_approved_version_id: string | null;
};

export type EntityVersionPointer = {
  id: string;
  active_version_id: string | null;
};

export type OwnerVersionHistoryRow = {
  id: string;
  version_number: number;
  version_kind:
    | 'WORKING'
    | 'RELEASE'
    | 'PROPOSAL'
    | 'RAW'
    | 'EDIT'
    | 'APPROVED'
    | 'PUBLIC';
  status: string;
  base_version_id: string | null;
  created_at: string;
  created_by_type: string;
  created_by_id: string;
  change_summary: string | null;
};

export type OwnerVersionHistory = {
  ownerId: string;
  activeVersionId: string | null;
  branchVersionIds?: {
    raw: string | null;
    edit: string | null;
    approved: string | null;
    public: string | null;
  };
  versions: OwnerVersionHistoryRow[];
};

export type OwnerVersionContent = {
  ownerId: string;
  activeVersionId: string | null;
  version: OwnerVersionHistoryRow & {
    content_md: string;
    content_json: Record<string, unknown> | null;
  };
};

@Injectable()
export class WorkspaceRecordVersionsDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async documents(documents: DocumentVersionPointers[]) {
    const client = this.supabase.createServiceRoleClient();
    const byDocument = new Map<string, DocumentSyncVersionRow[]>();
    const versionIds = uniqueIds(
      documents.flatMap((document) => [
        document.current_author_view_version_id,
        document.current_public_version_id,
        document.current_edit_version_id,
        document.current_raw_version_id,
        document.current_approved_version_id,
        document.current_active_version_id,
      ]),
    );
    for (let start = 0; start < versionIds.length; start += 100) {
      const ids = versionIds.slice(start, start + 100);
      const result = await client
        .from('story_document_versions')
        .select(
          'id,document_id,version_number,version_kind,status,content_md,content_json,skill_provenance_source_version_id',
        )
        .in('id', ids)
        .in('status', ['APPROVED', 'PUBLISHED', 'SUPERSEDED', 'RAW', 'DRAFT'])
        .range(0, ids.length - 1);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      appendBy(
        (result.data ?? []) as DocumentSyncVersionRow[],
        byDocument,
        (row) => row.document_id,
      );
    }

    // When both editor Active and reader Public are unset, the selected source
    // is the highest-numbered RAW in the owner's complete version group. Do
    // not rely on a nullable/stale current_raw_version_id pointer here.
    const rawFallbackOwners = documents
      .filter(
        (document) =>
          document.document_type === 'CHAPTER' &&
          !document.current_author_view_version_id &&
          !document.current_public_version_id,
      )
      .map((document) => document.id);
    for (let start = 0; start < rawFallbackOwners.length; start += 100) {
      const ownerIds = rawFallbackOwners.slice(start, start + 100);
      const result = await client
        .from('story_document_versions')
        .select(
          'id,document_id,version_number,version_kind,status,content_md,content_json,skill_provenance_source_version_id',
        )
        .in('document_id', ownerIds)
        .eq('version_kind', 'RAW')
        .eq('status', 'RAW')
        .order('version_number', { ascending: false });
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const seen = new Set<string>();
      for (const row of (result.data ?? []) as DocumentSyncVersionRow[]) {
        if (seen.has(row.document_id)) continue;
        seen.add(row.document_id);
        if (
          byDocument
            .get(row.document_id)
            ?.some((existing) => existing.id === row.id)
        )
          continue;
        appendBy([row], byDocument, (item) => item.document_id);
      }
    }
    return byDocument;
  }

  async entities(entities: EntityVersionPointer[]) {
    const client = this.supabase.createServiceRoleClient();
    const byEntity = new Map<string, EntitySyncVersionRow[]>();
    const versionIds = uniqueIds(
      entities.map((entity) => entity.active_version_id),
    );
    for (let start = 0; start < versionIds.length; start += 100) {
      const ids = versionIds.slice(start, start + 100);
      const result = await client
        .from('story_entity_versions')
        .select(
          'id,entity_id,version_number,version_kind,status,content_md,data_json',
        )
        .in('id', ids)
        .in('status', ['APPROVED', 'PUBLISHED'])
        .range(0, ids.length - 1);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      appendBy(
        (result.data ?? []) as EntitySyncVersionRow[],
        byEntity,
        (row) => row.entity_id,
      );
    }
    return byEntity;
  }

  async history(input: {
    projectId: string;
    recordType: 'DOCUMENT' | 'ENTITY';
    syncId: string;
  }): Promise<OwnerVersionHistory | null> {
    const client = this.supabase.createServiceRoleClient();
    const isDocument = input.recordType === 'DOCUMENT';
    const ownerTable = isDocument ? 'story_documents' : 'story_entities';
    const ownerIdColumn = isDocument ? 'document_id' : 'entity_id';
    const activeVersionColumn = isDocument
      ? 'current_active_version_id'
      : 'active_version_id';
    const versionTable = isDocument
      ? 'story_document_versions'
      : 'story_entity_versions';
    const documentOwnerColumns =
      'id,document_type,current_active_version_id,current_author_view_version_id,current_raw_version_id,current_edit_version_id,current_approved_version_id,current_public_version_id';
    const ownerResult = await client
      .from(ownerTable)
      .select(isDocument ? documentOwnerColumns : `id,${activeVersionColumn}`)
      .eq('project_id', input.projectId)
      .eq('sync_id', input.syncId)
      .maybeSingle();
    if (ownerResult.error) throw workspaceSyncDatabaseError(ownerResult.error);
    if (!ownerResult.data) return null;

    const owner = ownerResult.data as unknown as {
      id: string;
      document_type?: string;
      current_active_version_id?: string | null;
      current_author_view_version_id?: string | null;
      current_raw_version_id?: string | null;
      current_edit_version_id?: string | null;
      current_approved_version_id?: string | null;
      current_public_version_id?: string | null;
      active_version_id?: string | null;
    };
    const versionsResult = await client
      .from(versionTable)
      .select(
        'id,version_number,version_kind,status,base_version_id,created_at,created_by_type,created_by_id,change_summary',
      )
      .eq(ownerIdColumn, owner.id)
      .order('version_number', { ascending: false });
    if (versionsResult.error)
      throw workspaceSyncDatabaseError(versionsResult.error);

    const isChapter = isDocument && owner.document_type === 'CHAPTER';
    const activeVersionId = isChapter
      ? (owner.current_author_view_version_id ?? null)
      : isDocument
        ? (owner.current_active_version_id ?? null)
        : (owner.active_version_id ?? null);
    return {
      ownerId: owner.id,
      activeVersionId,
      versions: (
        (versionsResult.data ?? []) as OwnerVersionHistoryRow[]
      ).filter((version) =>
        isChapter
          ? ['RAW', 'EDIT', 'APPROVED', 'PUBLIC', 'RELEASE'].includes(
              version.version_kind,
            ) || version.id === owner.current_active_version_id
          : version.version_kind === 'RELEASE' ||
            version.id === activeVersionId,
      ),
      ...(isChapter
        ? {
            branchVersionIds: {
              raw: owner.current_raw_version_id ?? null,
              edit: owner.current_edit_version_id ?? null,
              approved: owner.current_approved_version_id ?? null,
              public: owner.current_public_version_id ?? null,
            },
          }
        : {}),
    };
  }

  async version(input: {
    projectId: string;
    recordType: 'DOCUMENT' | 'ENTITY';
    syncId: string;
    versionId: string;
  }): Promise<OwnerVersionContent | null> {
    const client = this.supabase.createServiceRoleClient();
    const isDocument = input.recordType === 'DOCUMENT';
    const ownerTable = isDocument ? 'story_documents' : 'story_entities';
    const ownerIdColumn = isDocument ? 'document_id' : 'entity_id';
    const activeVersionColumn = isDocument
      ? 'current_active_version_id'
      : 'active_version_id';
    const versionTable = isDocument
      ? 'story_document_versions'
      : 'story_entity_versions';
    const ownerResult = await client
      .from(ownerTable)
      .select(
        isDocument
          ? 'id,document_type,current_active_version_id,current_author_view_version_id'
          : `id,${activeVersionColumn}`,
      )
      .eq('project_id', input.projectId)
      .eq('sync_id', input.syncId)
      .maybeSingle();
    if (ownerResult.error) throw workspaceSyncDatabaseError(ownerResult.error);
    if (!ownerResult.data) return null;

    const owner = ownerResult.data as unknown as {
      id: string;
      document_type?: string;
      current_active_version_id?: string | null;
      current_author_view_version_id?: string | null;
      active_version_id?: string | null;
    };
    const contentColumn = isDocument ? 'content_json' : 'data_json';
    const versionResult = await client
      .from(versionTable)
      .select(
        `id,version_number,version_kind,status,base_version_id,created_at,created_by_type,created_by_id,change_summary,content_md,${contentColumn}`,
      )
      .eq(ownerIdColumn, owner.id)
      .eq('id', input.versionId)
      .maybeSingle();
    if (versionResult.error)
      throw workspaceSyncDatabaseError(versionResult.error);
    if (!versionResult.data) return null;

    const row = versionResult.data as OwnerVersionHistoryRow & {
      content_md: string;
      content_json?: Record<string, unknown> | null;
      data_json?: Record<string, unknown> | null;
    };
    return {
      ownerId: owner.id,
      activeVersionId:
        isDocument && owner.document_type === 'CHAPTER'
          ? (owner.current_author_view_version_id ?? null)
          : isDocument
            ? (owner.current_active_version_id ?? null)
            : (owner.active_version_id ?? null),
      version: {
        ...row,
        content_json: isDocument
          ? (row.content_json ?? null)
          : (row.data_json ?? {}),
      },
    };
  }
}

function appendBy<T>(
  rows: T[],
  map: Map<string, T[]>,
  key: (row: T) => string,
): void {
  for (const row of rows) {
    const id = key(row);
    map.set(id, [...(map.get(id) ?? []), row]);
  }
}

function uniqueIds(ids: Array<string | null | undefined>): string[] {
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}
