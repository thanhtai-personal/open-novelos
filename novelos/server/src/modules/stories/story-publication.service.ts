import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import type { ActivateChapterPublicDto } from '@server/root/modules/stories/dto/activate-chapter-public.dto';
import type { ActivateChapterAuthorViewDto } from '@server/root/modules/stories/dto/activate-chapter-author-view.dto';
import type { CreateChapterEditDto } from '@server/root/modules/stories/dto/create-chapter-edit.dto';
import type { UpdateChapterTitleDto } from '@server/root/modules/stories/dto/update-chapter-title.dto';
import type { PublishChapterEditDto } from '@server/root/modules/stories/dto/publish-chapter-edit.dto';
import type { SaveChapterEditDto } from '@server/root/modules/stories/dto/save-chapter-edit.dto';
import type { PublishStoryChaptersDto } from '@server/root/modules/stories/dto/publish-story-chapters.dto';
import type { PublishStoryMetadataDto } from '@server/root/modules/stories/dto/publish-story-metadata.dto';
import type { UpdateStoryPublicationDto } from '@server/root/modules/stories/dto/update-story-publication.dto';

type ProjectRow = {
  id: string;
  owner_user_id: string | null;
  slug: string;
  name: string;
};
type PublicationStoryRow = {
  id: string;
  project_id: string | null;
  slug: string;
  title: string;
  summary: string | null;
  cover_url: string | null;
  status: string;
  is_public: boolean;
  show_ai_generated_label: boolean;
  ai_usage_percent: number;
  public_published_at: string | null;
};
type StoryCoverUpload = { buffer: Buffer; mimetype: string; size: number };

const STORY_PUBLICATION_SELECT =
  'id,project_id,slug,title,summary,cover_url,status,is_public,show_ai_generated_label,ai_usage_percent,public_published_at';
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const STORY_COVER_BUCKET = 'story-covers';
const STORY_COVER_MAX_BYTES = 5_242_880;
const STORY_COVER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@Injectable()
export class StoryPublicationService {
  private readonly projectionLogger = new Logger(StoryPublicationService.name);

  constructor(
    private readonly auth: AuthService,
    private readonly supabase: SupabaseService,
    private readonly worldState: StoryWorldStateService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async getSettings(request: Request, projectKey: string) {
    const project = await this.requireProjectAccess(request, projectKey);
    const story = await this.findStoryForProject(project);
    return story
      ? this.toSettingsWithChapters(project, story)
      : this.emptySettings(project);
  }

  async updateSettings(
    request: Request,
    projectKey: string,
    dto: UpdateStoryPublicationDto,
  ) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('STORY_PUBLICATION_UPDATE_REQUIRED');
    }
    const project = await this.requireProjectAccess(request, projectKey);
    const current = await this.requireStoryForProject(project);
    if (!current.is_public && dto.isPublic === true) {
      throw new BadRequestException('PUBLIC_STORY_SNAPSHOT_REQUIRED');
    }
    const updates: Record<string, unknown> = {};
    if (dto.isPublic !== undefined) updates.is_public = dto.isPublic;
    if (dto.showAiGeneratedLabel !== undefined)
      updates.show_ai_generated_label = dto.showAiGeneratedLabel;
    if (dto.aiUsagePercent !== undefined)
      updates.ai_usage_percent = dto.aiUsagePercent;
    if (dto.title !== undefined) updates.title = dto.title.trim();
    if (dto.summary !== undefined) updates.summary = dto.summary.trim();
    if (dto.coverUrl !== undefined) updates.cover_url = dto.coverUrl.trim();
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .update(updates)
      .eq('id', current.id)
      .select(STORY_PUBLICATION_SELECT)
      .single<PublicationStoryRow>();
    if (error) throw new BadRequestException(error.message);
    return this.toSettingsWithChapters(project, data);
  }

  async listChapterContentVersions(
    request: Request,
    projectKey: string,
    documentId: string,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const document = await this.requireChapterDocument(project.id, documentId);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_document_versions')
      .select(
        'id,version_number,version_kind,status,base_version_id,created_by_type,created_by_id,change_summary,created_at,updated_at',
      )
      .eq('document_id', document.id)
      .in('version_kind', ['RAW', 'EDIT', 'PUBLIC', 'APPROVED', 'WORKING'])
      .order('version_number', { ascending: false });
    if (error) throw new BadRequestException(error.message);
    return {
      documentId: document.id,
      chapterNumber: document.metadata_json?.chapterNumber ?? null,
      rawVersionId: document.current_raw_version_id,
      editVersionId: document.current_edit_version_id,
      authorActiveVersionId: document.current_author_view_version_id,
      activePublicVersionId: document.current_public_version_id,
      legacyApprovedVersionId: document.current_approved_version_id,
      legacyWorkingVersionId: document.current_active_version_id,
      versions: data ?? [],
    };
  }

  async listCloudChapterOwners(
    request: Request,
    projectKey: string,
    pageText?: string,
    sortText?: string,
  ) {
    const page = pageText === undefined ? 1 : Number(pageText);
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new BadRequestException('CHAPTER_PAGE_INVALID');
    }
    if (sortText !== undefined && sortText !== 'asc' && sortText !== 'desc') {
      throw new BadRequestException('CHAPTER_SORT_INVALID');
    }
    const ascending = sortText !== 'desc';
    const project = await this.requireProjectAccess(request, projectKey);
    const pageSize = 30;
    const { data, count, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_documents')
      .select(
        'id,title,metadata_json,timeline_chapter_number,current_raw_version_id,current_edit_version_id,current_public_version_id',
        { count: 'exact' },
      )
      .eq('project_id', project.id)
      .eq('document_type', 'CHAPTER')
      .is('sync_deleted_at', null)
      // A chapter list is ordered by chapter number; owners without one are
      // not chapters (e.g. legacy README/index files imported as CHAPTER).
      .not('timeline_chapter_number', 'is', null)
      .order('timeline_chapter_number', { ascending })
      .order('created_at', { ascending })
      .range((page - 1) * pageSize, page * pageSize - 1);
    if (error) throw new BadRequestException(error.message);
    return {
      page,
      pageSize,
      total: count ?? 0,
      chapters: (data ?? []).map((row) => {
        const chapterNumber = Number(
          row.metadata_json?.chapterNumber ?? row.timeline_chapter_number,
        );
        return {
          documentId: row.id,
          title: row.title,
          chapterNumber:
            Number.isSafeInteger(chapterNumber) && chapterNumber > 0
              ? chapterNumber
              : null,
          rawVersionId: row.current_raw_version_id,
          editVersionId: row.current_edit_version_id,
          activePublicVersionId: row.current_public_version_id,
        };
      }),
    };
  }

  /**
   * Renames a chapter owner. Only the owner title changes; versions and prose
   * are untouched. metadata.chapterNumber is written only when it is missing
   * or explicitly changed, so a rename cannot silently reorder the chapter.
   */
  async updateChapterTitle(
    request: Request,
    projectKey: string,
    documentId: string,
    dto: UpdateChapterTitleDto,
  ) {
    if (!UUID_PATTERN.test(documentId)) {
      throw new BadRequestException('CHAPTER_DOCUMENT_ID_INVALID');
    }
    const title = dto.title.normalize('NFC').trim();
    if (!title) throw new BadRequestException('CHAPTER_TITLE_REQUIRED');
    const project = await this.requireProjectAccess(request, projectKey);
    const client = this.supabase.createServiceRoleClient();
    const { data: chapter, error } = await client
      .from('story_documents')
      .select('id,title,metadata_json,timeline_chapter_number')
      .eq('id', documentId)
      .eq('project_id', project.id)
      .eq('document_type', 'CHAPTER')
      .is('sync_deleted_at', null)
      .maybeSingle<{
        id: string;
        title: string;
        metadata_json: Record<string, unknown> | null;
        timeline_chapter_number: number | null;
      }>();
    if (error) throw new BadRequestException(error.message);
    if (!chapter) throw new NotFoundException('Chapter not found');

    const metadata = chapter.metadata_json ?? {};
    const storedNumber = Number(metadata.chapterNumber);
    const currentNumber =
      Number.isSafeInteger(storedNumber) && storedNumber > 0
        ? storedNumber
        : chapter.timeline_chapter_number;
    const nextNumber = dto.chapterNumber ?? currentNumber ?? null;
    if (
      dto.chapterNumber !== undefined &&
      dto.chapterNumber !== currentNumber
    ) {
      const { count, error: takenError } = await client
        .from('story_documents')
        .select('id', { count: 'exact', head: true })
        .eq('project_id', project.id)
        .eq('document_type', 'CHAPTER')
        .is('sync_deleted_at', null)
        .eq('timeline_chapter_number', dto.chapterNumber)
        .neq('id', chapter.id);
      if (takenError) throw new BadRequestException(takenError.message);
      if (count) throw new ConflictException('CHAPTER_NUMBER_TAKEN');
    }
    const update: Record<string, unknown> = { title };
    if (nextNumber !== null && metadata.chapterNumber !== nextNumber) {
      update.metadata_json = { ...metadata, chapterNumber: nextNumber };
    }
    const { error: updateError } = await client
      .from('story_documents')
      .update(update)
      .eq('id', chapter.id)
      .eq('project_id', project.id);
    if (updateError) throw new BadRequestException(updateError.message);
    return { documentId: chapter.id, title, chapterNumber: nextNumber };
  }

  /**
   * PERF-02: database-bounded approved chapter metadata. No content_md,
   * versions history, Canon or other workspace records are fetched here.
   * The existing publish RPC loads/validates the explicitly selected version.
   */
  async listApprovedChapterPage(
    request: Request,
    projectKey: string,
    pageText?: string,
  ) {
    const page = pageText === undefined ? 1 : Number(pageText);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) {
      throw new BadRequestException('APPROVED_CHAPTER_PAGE_INVALID');
    }
    const project = await this.requireProjectAccess(request, projectKey);
    const pageSize = 30;
    const { data, count, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_documents')
      .select('id,title,metadata_json,current_approved_version_id', {
        count: 'exact',
      })
      .eq('project_id', project.id)
      .eq('document_type', 'CHAPTER')
      .is('sync_deleted_at', null)
      .not('current_approved_version_id', 'is', null)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range((page - 1) * pageSize, page * pageSize - 1);
    if (error) throw new BadRequestException(error.message);
    return {
      page,
      pageSize,
      total: count ?? 0,
      chapters: (data ?? []).flatMap((row) => {
        const chapterNumber = Number(row.metadata_json?.chapterNumber);
        // The legacy publishing RPC requires a stable positive chapter number.
        // Do not invent one from row position or title.
        if (
          !Number.isSafeInteger(chapterNumber) ||
          chapterNumber < 1 ||
          !row.current_approved_version_id
        )
          return [];
        return [
          {
            documentId: row.id,
            approvedVersionId: row.current_approved_version_id,
            number: chapterNumber,
            title: row.title,
          },
        ];
      }),
    };
  }

  async getChapterContentVersion(
    request: Request,
    projectKey: string,
    documentId: string,
    versionId: string,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const document = await this.requireChapterDocument(project.id, documentId);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_document_versions')
      .select(
        'id,document_id,version_number,version_kind,status,content_md,content_json,base_version_id,created_by_type,created_by_id,change_summary,created_at,updated_at',
      )
      .eq('document_id', document.id)
      .eq('id', versionId)
      .maybeSingle();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Chapter version not found');
    return {
      ...data,
      active: document.current_author_view_version_id === versionId,
    };
  }

  async createChapterEdit(
    request: Request,
    projectKey: string,
    documentId: string,
    dto: CreateChapterEditDto,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const actor = await this.auth.requireAuthor(request);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('create_author_chapter_edit', {
        p_project_id: project.id,
        p_document_id: documentId,
        p_source_version_id: dto.sourceVersionId,
        p_author_id: actor.id,
        p_summary: dto.summary ?? null,
      });
    if (error) throw new BadRequestException(error.message);
    // The editor only shows the author-view pointer. A new EDIT that is not
    // selected would leave the editor on the locked source version, and a
    // reload would look like the EDIT was lost.
    const versionId = (data as { versionId?: string } | null)?.versionId;
    if (versionId) {
      const selected = await this.supabase
        .createServiceRoleClient()
        .rpc('select_author_chapter_view_version', {
          p_project_id: project.id,
          p_document_id: documentId,
          p_version_id: versionId,
          p_author_id: actor.id,
        });
      if (selected.error) {
        this.projectionLogger.warn(
          `Chapter EDIT created but could not become editor ACTIVE: ${selected.error.message}`,
        );
        return { ...data, authorActiveVersionId: null };
      }
      return { ...data, authorActiveVersionId: versionId };
    }
    return data;
  }

  async saveChapterEdit(
    request: Request,
    projectKey: string,
    versionId: string,
    dto: SaveChapterEditDto,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const actor = await this.auth.requireAuthor(request);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('save_author_chapter_edit', {
        p_project_id: project.id,
        p_edit_version_id: versionId,
        p_content_md: dto.contentMd,
        p_expected_updated_at: dto.expectedUpdatedAt,
        p_author_id: actor.id,
        p_summary: dto.summary ?? null,
      });
    if (error) throw new BadRequestException(error.message);
    // The author edit is saved regardless of whether projection extraction is ready.
    try {
      const chapter = await this.supabase
        .createServiceRoleClient()
        .from('story_document_versions')
        .select('document_id')
        .eq('id', versionId)
        .maybeSingle<{ document_id: string }>();
      if (chapter.error) throw chapter.error;
      if (chapter.data?.document_id) {
        const owner = await this.supabase
          .createServiceRoleClient()
          .from('story_documents')
          .select('metadata_json')
          .eq('id', chapter.data.document_id)
          .eq('project_id', project.id)
          .maybeSingle<{ metadata_json: Record<string, unknown> | null }>();
        if (owner.error) throw owner.error;
        const number = Number(owner.data?.metadata_json?.chapterNumber);
        if (Number.isSafeInteger(number) && number > 0)
          await this.worldState.captureProvisionalChapter({
            projectId: project.id,
            authorId: actor.id,
            chapter: number,
            versionId,
          });
      }
    } catch (projectionError) {
      this.projectionLogger.warn(
        `Author chapter edit saved; provisional projection pending: ${projectionError instanceof Error ? projectionError.message : String(projectionError)}`,
      );
    }
    return data;
  }

  async publishChapterEdit(
    request: Request,
    projectKey: string,
    documentId: string,
    dto: PublishChapterEditDto,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const actor = await this.auth.requireAuthor(request);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('publish_author_chapter_edit', {
        p_project_id: project.id,
        p_document_id: documentId,
        p_edit_version_id: dto.editVersionId,
        p_author_id: actor.id,
      });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async activateChapterAuthorView(
    request: Request,
    projectKey: string,
    documentId: string,
    dto: ActivateChapterAuthorViewDto,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const actor = await this.auth.requireAuthor(request);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('select_author_chapter_view_version', {
        p_project_id: project.id,
        p_document_id: documentId,
        p_version_id: dto.versionId,
        p_author_id: actor.id,
      });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async activateChapterPublic(
    request: Request,
    projectKey: string,
    documentId: string,
    dto: ActivateChapterPublicDto,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const actor = await this.auth.requireAuthor(request);
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('activate_author_chapter_public', {
        p_project_id: project.id,
        p_document_id: documentId,
        p_public_version_id: dto.publicVersionId,
        p_author_id: actor.id,
      });
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async publishMetadata(
    request: Request,
    projectKey: string,
    dto: PublishStoryMetadataDto,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.rpc('publish_story_metadata', {
      p_project_id: project.id,
      p_title: dto.title.trim(),
      p_summary: dto.summary.trim(),
      p_cover_url: dto.coverUrl.trim(),
      p_show_ai_generated_label: dto.showAiGeneratedLabel,
      p_ai_usage_percent: dto.aiUsagePercent,
    });
    if (error) throw new BadRequestException(error.message);
    return this.toSettingsWithChapters(
      project,
      await this.requireStoryForProject(project),
    );
  }

  async publishChapters(
    request: Request,
    projectKey: string,
    dto: PublishStoryChaptersDto,
  ) {
    const project = await this.requireProjectAccess(request, projectKey);
    const actor = await this.auth.requireAuthor(request);
    const client = this.supabase.createServiceRoleClient();
    const cloudBranchChapters = dto.chapters.filter((chapter) =>
      Boolean(chapter.documentId || chapter.approvedVersionId),
    );
    if (
      cloudBranchChapters.length &&
      cloudBranchChapters.length !== dto.chapters.length
    ) {
      throw new BadRequestException('PUBLIC_CHAPTER_SOURCE_MIXED');
    }
    if (cloudBranchChapters.length) {
      if (
        cloudBranchChapters.some(
          (chapter) => !chapter.documentId || !chapter.approvedVersionId,
        )
      ) {
        throw new BadRequestException(
          'PUBLIC_CHAPTER_APPROVED_VERSION_REQUIRED',
        );
      }
      const { error } = await client.rpc('publish_author_chapter_snapshots', {
        p_project_id: project.id,
        p_author_id: actor.id,
        p_chapters: cloudBranchChapters.map((chapter) => ({
          documentId: chapter.documentId,
          approvedVersionId: chapter.approvedVersionId,
        })),
      });
      if (error) throw new BadRequestException(error.message);
      return this.toSettingsWithChapters(
        project,
        await this.requireStoryForProject(project),
      );
    }

    // Local author prose becomes an EDIT and an immutable PUBLIC snapshot in one transaction.
    const payload = dto.chapters.map((chapter) => ({
      number: chapter.number,
      title: chapter.title.trim(),
      content: chapter.content,
      ...(chapter.excerpt ? { excerpt: chapter.excerpt.trim() } : {}),
    }));
    const { error } = await client.rpc('publish_author_chapter_snapshots', {
      p_project_id: project.id,
      p_author_id: actor.id,
      p_chapters: payload,
    });
    if (error) throw new BadRequestException(error.message);
    return this.toSettingsWithChapters(
      project,
      await this.requireStoryForProject(project),
    );
  }

  async unpublishChapter(
    request: Request,
    projectKey: string,
    chapterNumber: number,
  ) {
    if (!Number.isInteger(chapterNumber) || chapterNumber <= 0) {
      throw new BadRequestException('PUBLIC_CHAPTER_INVALID');
    }
    const project = await this.requireProjectAccess(request, projectKey);
    const actor = await this.auth.requireAuthor(request);
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.rpc('unpublish_author_chapter_public', {
      p_project_id: project.id,
      p_chapter_number: chapterNumber,
      p_author_id: actor.id,
    });
    if (error) throw new BadRequestException(error.message);
    return this.toSettingsWithChapters(
      project,
      await this.requireStoryForProject(project),
    );
  }

  async uploadCover(
    request: Request,
    projectKey: string,
    file: StoryCoverUpload | undefined,
  ) {
    if (!file) throw new BadRequestException('STORY_COVER_REQUIRED');
    if (!STORY_COVER_MIME_TYPES.has(file.mimetype))
      throw new BadRequestException('STORY_COVER_TYPE_UNSUPPORTED');
    if (file.size <= 0 || file.size > STORY_COVER_MAX_BYTES)
      throw new BadRequestException('STORY_COVER_TOO_LARGE');
    const project = await this.requireProjectAccess(request, projectKey);
    const extension =
      file.mimetype === 'image/png'
        ? 'png'
        : file.mimetype === 'image/webp'
          ? 'webp'
          : 'jpg';
    const objectPath = `${project.id}/cover.${extension}`;
    const client = this.supabase.createServiceRoleClient();
    await this.ensureStoryCoverBucket(client);
    try {
      const { error } = await client.storage
        .from(STORY_COVER_BUCKET)
        .upload(objectPath, file.buffer, {
          cacheControl: '3600',
          contentType: file.mimetype,
          upsert: true,
        });
      if (error) throw error;
      const { data } = client.storage
        .from(STORY_COVER_BUCKET)
        .getPublicUrl(objectPath);
      if (!data.publicUrl) throw new Error('STORY_COVER_PUBLIC_URL_MISSING');
      return { coverUrl: `${data.publicUrl}?v=${Date.now()}` };
    } catch (error) {
      throw new ServiceUnavailableException(this.storyCoverStorageError(error));
    }
  }

  private async toSettingsWithChapters(
    project: ProjectRow,
    story: PublicationStoryRow,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select('chapter_number,title,excerpt')
      .eq('story_id', story.id)
      .eq('status', 'published')
      .order('chapter_number', { ascending: true });
    if (error) throw new BadRequestException(error.message);
    const publishedChapters = (data ?? []).flatMap((row) => {
      const value = row as {
        chapter_number?: unknown;
        title?: unknown;
        excerpt?: unknown;
      };
      return typeof value.chapter_number === 'number' &&
        typeof value.title === 'string'
        ? [
            {
              number: value.chapter_number,
              title: value.title,
              excerpt: typeof value.excerpt === 'string' ? value.excerpt : null,
            },
          ]
        : [];
    });
    return {
      ...this.toSettings(project, story),
      publishedChapters,
      publishedChapterNumbers: publishedChapters.map(
        (chapter) => chapter.number,
      ),
      publishedChapterCount: publishedChapters.length,
    };
  }

  private async ensureStoryCoverBucket(
    client: ReturnType<SupabaseService['createServiceRoleClient']>,
  ) {
    try {
      const { data, error } =
        await client.storage.getBucket(STORY_COVER_BUCKET);
      if (data && !error) return;
      const { error: createError } = await client.storage.createBucket(
        STORY_COVER_BUCKET,
        {
          public: true,
          fileSizeLimit: STORY_COVER_MAX_BYTES,
          allowedMimeTypes: [...STORY_COVER_MIME_TYPES],
        },
      );
      if (createError && !this.isBucketAlreadyExistsError(createError))
        throw createError;
    } catch (error) {
      throw new ServiceUnavailableException(this.storyCoverStorageError(error));
    }
  }
  private isBucketAlreadyExistsError(error: unknown) {
    const message = this.errorMessage(error).toLowerCase();
    return message.includes('already exists') || message.includes('duplicate');
  }
  private storyCoverStorageError(error: unknown) {
    const message = this.errorMessage(error);
    return message
      ? `STORY_COVER_STORAGE_ERROR: ${message}`
      : 'STORY_COVER_STORAGE_ERROR';
  }
  private errorMessage(error: unknown) {
    if (error instanceof Error) return error.message;
    if (typeof error === 'object' && error !== null && 'message' in error) {
      const message = (error as { message?: unknown }).message;
      if (typeof message === 'string') return message;
    }
    return '';
  }
  private async requireChapterDocument(projectId: string, documentId: string) {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('story_documents')
      .select(
        'id,metadata_json,current_raw_version_id,current_edit_version_id,current_public_version_id,current_approved_version_id,current_active_version_id,current_author_view_version_id',
      )
      .eq('project_id', projectId)
      .eq('document_type', 'CHAPTER')
      .eq('id', documentId)
      .is('sync_deleted_at', null)
      .maybeSingle<{
        id: string;
        metadata_json: Record<string, unknown> | null;
        current_raw_version_id: string | null;
        current_edit_version_id: string | null;
        current_public_version_id: string | null;
        current_approved_version_id: string | null;
        current_active_version_id: string | null;
        current_author_view_version_id: string | null;
      }>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Chapter document not found');
    return data;
  }

  private async requireProjectAccess(
    request: Request,
    projectKey: string,
  ): Promise<ProjectRow> {
    const user = await this.auth.requireAuthor(request);
    try {
      const rows = await this.authRepository.findWorkspaceProjectsByRef({
        projectRef: projectKey,
        ...(user.role === 'admin' ? {} : { ownerUserId: user.id }),
        includeSyncId: false,
      });
      if (!rows.length) throw new NotFoundException('Project not found');
      if (rows.length > 1)
        throw new ConflictException('Project reference is ambiguous');
      const project = rows[0];
      if (user.role !== 'admin' && project.owner_user_id !== user.id) {
        throw new ForbiddenException('Project access denied');
      }
      return project;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException ||
        error instanceof ForbiddenException
      )
        throw error;
      throw new BadRequestException(
        error instanceof Error ? error.message : 'PROJECT_ACCESS_CHECK_FAILED',
      );
    }
  }
  private async findStoryForProject(
    project: ProjectRow,
  ): Promise<PublicationStoryRow | null> {
    const client = this.supabase.createServiceRoleClient();
    let result = await client
      .from('stories')
      .select(STORY_PUBLICATION_SELECT)
      .eq('project_id', project.id)
      .maybeSingle<PublicationStoryRow>();
    if (result.error) throw new BadRequestException(result.error.message);
    if (!result.data) {
      result = await client
        .from('stories')
        .select(STORY_PUBLICATION_SELECT)
        .eq('slug', project.slug)
        .maybeSingle<PublicationStoryRow>();
      if (result.error) throw new BadRequestException(result.error.message);
    }
    return result.data ?? null;
  }
  private async requireStoryForProject(
    project: ProjectRow,
  ): Promise<PublicationStoryRow> {
    const story = await this.findStoryForProject(project);
    if (!story) throw new NotFoundException('Story not found for project');
    return story;
  }
  private emptySettings(project: ProjectRow) {
    return {
      projectId: project.id,
      projectSlug: project.slug,
      storyId: null,
      slug: project.slug,
      title: project.name,
      summary: null,
      coverUrl: null,
      lifecycleStatus: 'draft',
      isPublic: false,
      showAiGeneratedLabel: false,
      aiUsagePercent: 0,
      publicPublishedAt: null,
      publishedChapters: [],
      publishedChapterNumbers: [],
      publishedChapterCount: 0,
    };
  }
  private toSettings(project: ProjectRow, story: PublicationStoryRow) {
    return {
      projectId: project.id,
      projectSlug: project.slug,
      storyId: story.id,
      slug: story.slug,
      title: story.title,
      summary: story.summary,
      coverUrl: story.cover_url,
      lifecycleStatus: story.status,
      isPublic: story.is_public,
      showAiGeneratedLabel: story.show_ai_generated_label,
      aiUsagePercent: story.ai_usage_percent,
      publicPublishedAt: story.public_published_at,
    };
  }
}
