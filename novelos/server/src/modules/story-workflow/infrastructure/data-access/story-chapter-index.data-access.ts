import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

type ChapterDocumentRow = {
  id: string;
  slug: string;
  title: string;
  current_public_version_id: string | null;
  metadata_json: Record<string, unknown> | null;
};

type ChapterVersionSummaryRow = {
  id: string;
  document_id: string;
  version_number: number;
  version_kind: string;
  status: string;
  knowledge_version: number;
  created_at: string;
};

@Injectable()
export class StoryChapterIndexDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async pageCurrent(
    projectId: string,
    chapterNumbers: number[],
    options: {
      page?: number;
      pageSize?: number;
      sortOrder?: 'asc' | 'desc';
    },
  ) {
    if (!chapterNumbers.length) return { rows: [], total: 0 };
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('novelos_mcp_page_current_chapters', {
        p_project_id: projectId,
        p_chapter_numbers: chapterNumbers,
        // Kept null for RPC compatibility. Chapter inventory is owner-only;
        // version status belongs to the owner's version group, not this index.
        p_status: null,
        p_page: options.page ?? 1,
        p_page_size: options.pageSize ?? 20,
        p_desc: options.sortOrder === 'desc',
      });
    if (error) throw mapStoryDatabaseError(error);
    const result = data as {
      rows?: Array<{
        id: string;
        slug: string;
        title: string;
        metadata_json: Record<string, unknown> | null;
        chapter_number: number;
      }>;
      total?: number;
    } | null;
    return { rows: result?.rows ?? [], total: result?.total ?? 0 };
  }

  async pageImported(
    projectId: string,
    options: {
      page?: number;
      pageSize?: number;
      sortOrder?: 'asc' | 'desc';
    },
  ) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('novelos_mcp_page_imported_chapters', {
        p_project_id: projectId,
        // Legacy status filtering is ignored: this endpoint returns owner rows.
        p_status: null,
        p_page: options.page ?? 1,
        p_page_size: options.pageSize ?? 20,
        p_desc: options.sortOrder === 'desc',
      });
    if (error) throw mapStoryDatabaseError(error);
    const result = data as {
      rows?: Array<{
        id: string;
        slug: string;
        title: string;
        metadata_json: Record<string, unknown> | null;
        chapter_number: number;
      }>;
      total?: number;
    } | null;
    return { rows: result?.rows ?? [], total: result?.total ?? 0 };
  }

  async listPublished(projectId: string) {
    const client = this.supabase.createServiceRoleClient();
    const documents: ChapterDocumentRow[] = [];
    const pageSize = 200;

    for (let offset = 0; ; offset += pageSize) {
      const result = await client
        .from('story_documents')
        .select('id,slug,title,current_public_version_id,metadata_json')
        .eq('project_id', projectId)
        .eq('document_type', 'CHAPTER')
        .is('sync_deleted_at', null)
        .not('current_public_version_id', 'is', null)
        .range(offset, offset + pageSize - 1);
      if (result.error) throw mapStoryDatabaseError(result.error);

      const rows = (result.data ?? []) as ChapterDocumentRow[];
      documents.push(...rows);
      if (rows.length < pageSize) break;
    }

    const versionIds = documents
      .map((document) => document.current_public_version_id)
      .filter((id): id is string => Boolean(id));
    if (!versionIds.length) return [];

    const versions: ChapterVersionSummaryRow[] = [];
    for (let offset = 0; offset < versionIds.length; offset += 100) {
      const result = await client
        .from('story_document_versions')
        .select(
          'id,document_id,version_number,version_kind,status,knowledge_version,created_at',
        )
        .in('id', versionIds.slice(offset, offset + 100));
      if (result.error) throw mapStoryDatabaseError(result.error);
      versions.push(...((result.data ?? []) as ChapterVersionSummaryRow[]));
    }

    const versionById = new Map(
      versions.map((version) => [version.id, version]),
    );
    return documents.flatMap((document) => {
      const version = document.current_public_version_id
        ? versionById.get(document.current_public_version_id)
        : null;
      return version?.document_id === document.id &&
        version.version_kind === 'PUBLIC' &&
        version.status === 'PUBLISHED'
        ? [{ document, version }]
        : [];
    });
  }
}
