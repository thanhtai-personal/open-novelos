import { Injectable } from '@nestjs/common';
import type { ListStoryChaptersDto } from '@server/root/modules/story-workflow/dto/list-story-chapters.dto';
import { StoryChapterIndexDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-chapter-index.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { currentChapterNumbers } from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import { formatKnowledgeVersion } from '@server/root/modules/story-workflow/knowledge-version.util';
import {
  boundedSourcePath,
  excerpt,
} from '@server/root/modules/story-workflow/story-context-content.util';

@Injectable()
export class StoryChaptersReadService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly chapters: StoryChapterIndexDataAccess,
    private readonly records: StoryRecordsDataAccess,
  ) {}

  async list(projectRef: string, dto: ListStoryChaptersDto) {
    const project = await this.projects.resolve(projectRef);
    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 20;
    // Chapter index rows identify owners only. Version/status is resolved
    // from each owner's version group by getStoryDocument(CURRENT).
    const documents = await this.records.listActiveDocuments(project.id, {
      documentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
    });
    const currentNumbers = currentChapterNumbers(documents);
    const inventory =
      currentNumbers.size > 0
        ? await this.chapters.pageCurrent(
            project.id,
            Array.from(currentNumbers),
            {
              page,
              pageSize,
              // Legacy status filter is intentionally ignored: status is a
              // property of a selected version, not of the chapter owner.
              sortOrder: dto.sortOrder,
            },
          )
        : await this.chapters.pageImported(project.id, {
            page,
            pageSize,
            // Legacy status filter is intentionally ignored for owner index.
            sortOrder: dto.sortOrder,
          });
    const total = inventory.total;
    const items = inventory.rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: excerpt(row.title, 240),
      sourcePath: boundedSourcePath(row.metadata_json),
      chapterNumber: row.chapter_number,
    }));

    await this.projects.auditGpt(
      project.id,
      'story.gpt.chapters.list',
      'PROJECT',
      project.id,
      {
        page,
        pageSize,
        // Owner-only index; no version status is used for filtering.
        sortOrder: dto.sortOrder ?? 'asc',
        total,
      },
    );

    return {
      knowledgeVersion: formatKnowledgeVersion(
        project.active_knowledge_version,
      ),
      items,
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
      hasNext: page * pageSize < total,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        hasNext: page * pageSize < total,
      },
      chapterization:
        currentNumbers.size > 0
          ? { level: 'CURRENT', status: 'CHAPTERIZED' }
          : { level: 'LV0', status: 'UNCHAPTERIZED' },
    };
  }
}
