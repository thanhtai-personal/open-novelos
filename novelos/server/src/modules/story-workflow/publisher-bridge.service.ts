import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { GetPublisherChapterDto } from '@server/root/modules/story-workflow/dto/get-publisher-chapter.dto';
import { StoryChapterIndexDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-chapter-index.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { PublisherOpenIdService } from '@server/root/modules/story-workflow/publisher-open-id.service';
import { currentChapterNumbers } from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import { chapterNumber } from '@server/root/modules/story-workflow/story-context-content.util';

@Injectable()
export class PublisherBridgeService {
  constructor(
    private readonly openIds: PublisherOpenIdService,
    private readonly projects: StoryProjectDataAccess,
    private readonly chapters: StoryChapterIndexDataAccess,
    private readonly records: StoryRecordsDataAccess,
  ) {}

  async session(authorization: string | undefined) {
    const { principal, project } = await this.resolveContext(authorization);
    return {
      openId: principal.openId,
      project: { id: project.id, slug: project.slug, name: project.name },
    };
  }

  async chapter(
    authorization: string | undefined,
    dto: GetPublisherChapterDto,
  ) {
    const requestedTitle = dto.title?.trim() ?? '';
    if (!dto.chapterNumber && !requestedTitle) {
      throw new BadRequestException({
        code: 'PUBLISHER_CHAPTER_SELECTOR_REQUIRED',
        message: 'chapterNumber or title is required',
        details: {},
      });
    }

    const { project } = await this.resolveContext(authorization);
    const activeDocuments = await this.records.listActiveDocuments(project.id, {
      documentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
    });
    const currentNumbers = currentChapterNumbers(activeDocuments);
    if (currentNumbers.size === 0) {
      throw new NotFoundException({
        code: 'PUBLISHER_PROJECT_UNCHAPTERIZED',
        message:
          'The project is LV0 — UNCHAPTERIZED and has no CURRENT chapter list',
        details: { projectId: project.id },
      });
    }

    const rows = (await this.chapters.listPublished(project.id)).filter(
      ({ document }) =>
        currentNumbers.has(chapterNumber(document.metadata_json)),
    );

    const matches = dto.chapterNumber
      ? rows.filter(
          ({ document }) =>
            chapterNumber(document.metadata_json) === dto.chapterNumber,
        )
      : rows.filter(
          ({ document }) =>
            normalizeTitle(document.title) === normalizeTitle(requestedTitle),
        );

    if (matches.length > 1) {
      throw new ConflictException({
        code: 'PUBLISHER_CHAPTER_AMBIGUOUS',
        message: 'Multiple published chapters match the selector',
        details: {
          projectId: project.id,
          chapterNumber: dto.chapterNumber ?? null,
          title: requestedTitle || null,
        },
      });
    }
    const selected = matches[0];
    if (!selected) {
      throw new NotFoundException({
        code: 'PUBLISHER_CHAPTER_NOT_FOUND',
        message: 'Chapter was not found in the CURRENT chapter list',
        details: {
          projectId: project.id,
          chapterNumber: dto.chapterNumber ?? null,
          title: requestedTitle || null,
        },
      });
    }

    const row = await this.records.getPublishedChapter(
      project.id,
      selected.document.id,
    );
    if (!row || row.document.document_type !== 'CHAPTER') {
      throw new NotFoundException({
        code: 'PUBLISHER_CHAPTER_CONTENT_NOT_FOUND',
        message: 'Current chapter content was not found',
        details: { projectId: project.id, chapterId: selected.document.id },
      });
    }

    return {
      project: { id: project.id, slug: project.slug, name: project.name },
      chapter: {
        id: row.document.id,
        slug: row.document.slug,
        title: row.document.title,
        chapterNumber: chapterNumber(row.document.metadata_json),
        version: row.version.version_number,
        status: row.version.status,
      },
      content: row.version.content_md,
    };
  }

  private async resolveContext(authorization: string | undefined) {
    const principal = await this.openIds.authenticate(
      bearerToken(authorization),
    );
    const project = await this.projects.resolveForUser(
      principal.userId,
      principal.projectId,
      false,
    );
    return { principal, project };
  }
}

function bearerToken(authorization: string | undefined): string {
  const value = authorization?.trim() ?? '';
  const match = value.match(/^Bearer\s+(.+)$/iu);
  const token = match?.[1]?.trim() ?? '';
  if (!token) {
    throw new UnauthorizedException({
      code: 'UNAUTHORIZED',
      message: 'Missing GPT Open ID token',
      details: {},
    });
  }
  return token;
}

function normalizeTitle(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('vi');
}
