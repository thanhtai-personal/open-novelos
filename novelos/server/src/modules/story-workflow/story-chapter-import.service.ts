import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { ImportStoryChaptersDto } from '@server/root/modules/story-workflow/dto/import-story-chapters.dto';
import {
  mapStoryDatabaseError,
  storyError,
} from '@server/root/modules/story-workflow/story-error.util';

@Injectable()
export class StoryChapterImportService {
  constructor(private readonly supabase: SupabaseService) {}

  async import(
    projectId: string,
    authorId: string,
    dto: ImportStoryChaptersDto,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc(
      'import_story_chapters_from_author',
      {
        p_project_id: projectId,
        p_author_id: authorId,
        p_chapters: dto.chapters,
      },
    );
    if (error) throw mapStoryDatabaseError(error);
    if (!data || Number(data.importedCount) === 0) return data;
    const graph = await client.rpc('rebuild_story_graph_from_cloud', {
      p_project_id: projectId,
      p_actor_id: authorId,
    });
    if (graph.error) {
      return {
        ...data,
        graphStatus: 'PENDING',
        warnings: [
          {
            code: 'IMPORTED_CHAPTER_GRAPH_PENDING',
            severity: 'WARNING',
            message:
              'Chapters were imported; refresh the Story Graph before linking them to outline nodes.',
          },
        ],
      };
    }
    return { ...data, graphStatus: 'CURRENT' };
  }

  /**
   * Give an existing CHAPTER owner (e.g. created in the admin editor) the
   * chapter number it lacks, so the chapter inventory and the Story Graph
   * CHAPTER-NNNN node resolve to it. Only metadata changes; prose and
   * versions are untouched. Refuses a number already held by another owner.
   */
  async assignChapterNumber(
    projectId: string,
    authorId: string,
    input: { targetId: string; chapterNumber: number; dryRun?: boolean },
  ) {
    const client = this.supabase.createServiceRoleClient();
    const columns =
      'id,sync_id,slug,title,metadata_json,timeline_chapter_number';
    type OwnerRow = {
      id: string;
      sync_id: string;
      slug: string;
      title: string;
      metadata_json: Record<string, unknown> | null;
      timeline_chapter_number: number | null;
    };
    const owner = await client
      .from('story_documents')
      .select(columns)
      .eq('project_id', projectId)
      .eq('document_type', 'CHAPTER')
      .is('sync_deleted_at', null)
      .or(`id.eq.${input.targetId},sync_id.eq.${input.targetId}`)
      .maybeSingle<OwnerRow>();
    if (owner.error) throw mapStoryDatabaseError(owner.error);
    if (!owner.data) {
      throw storyError('NOT_FOUND', 'Chapter owner was not found', {
        targetId: input.targetId,
      });
    }
    const document = owner.data;
    const base = {
      documentId: document.id,
      syncId: document.sync_id,
      title: document.title,
      previousChapterNumber: document.timeline_chapter_number,
      chapterNumber: input.chapterNumber,
    };

    const holders = await client
      .from('story_documents')
      .select('id,title')
      .eq('project_id', projectId)
      .eq('document_type', 'CHAPTER')
      .is('sync_deleted_at', null)
      .eq('timeline_chapter_number', input.chapterNumber)
      .neq('id', document.id)
      .limit(5);
    if (holders.error) throw mapStoryDatabaseError(holders.error);
    if ((holders.data ?? []).length > 0) {
      return { ...base, status: 'CONFLICT', conflictingOwners: holders.data };
    }

    const metadata = document.metadata_json ?? {};
    if (
      document.timeline_chapter_number === input.chapterNumber &&
      Number(metadata.chapterNumber) === input.chapterNumber
    ) {
      return { ...base, status: 'UNCHANGED' };
    }
    if (input.dryRun) return { ...base, status: 'WOULD_ASSIGN', dryRun: true };

    const updated = await client
      .from('story_documents')
      .update({
        metadata_json: {
          ...metadata,
          chapterNumber: input.chapterNumber,
          chapterNumberAssignedBy: authorId,
        },
      })
      .eq('project_id', projectId)
      .eq('id', document.id)
      .is('sync_deleted_at', null)
      .select('timeline_chapter_number')
      .maybeSingle<{ timeline_chapter_number: number | null }>();
    if (updated.error) throw mapStoryDatabaseError(updated.error);
    if (!updated.data) {
      throw storyError(
        'VERSION_CONFLICT',
        'Chapter owner changed while assigning its number',
      );
    }

    const graph = await client.rpc('rebuild_story_graph_from_cloud', {
      p_project_id: projectId,
      p_actor_id: authorId,
    });
    return {
      ...base,
      status: 'ASSIGNED',
      timelineChapterNumber: updated.data.timeline_chapter_number,
      graphStatus: graph.error ? 'PENDING' : 'CURRENT',
      ...(graph.error
        ? {
            warnings: [
              {
                code: 'CHAPTER_NUMBER_GRAPH_PENDING',
                severity: 'WARNING',
                message:
                  'The chapter number was saved; refresh the Story Graph before linking this chapter.',
              },
            ],
          }
        : {}),
    };
  }
}
