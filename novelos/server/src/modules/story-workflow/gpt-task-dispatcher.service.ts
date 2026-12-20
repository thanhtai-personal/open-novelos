import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  GptTaskDispatchDto,
  type GptTaskType,
} from '@server/root/modules/story-workflow/dto/gpt-task-dispatch.dto';
import { ListStoryResourcesDto } from '@server/root/modules/story-workflow/dto/list-story-resources.dto';
import { ReviewChapterConceptBankDto } from '@server/root/modules/story-workflow/dto/review-chapter-concept-bank.dto';
import { PrepareWritingToolsetDto } from '@server/root/modules/story-workflow/dto/prepare-writing-toolset.dto';
import { SearchStylesDto } from '@server/root/modules/story-workflow/dto/search-styles.dto';
import { StoryResourceReferenceDto } from '@server/root/modules/story-workflow/dto/story-resource-reference.dto';
import { StoryReferenceRetrievalService } from '@server/root/modules/story-workflow/story-reference-retrieval.service';
import { ChapterConceptBankService } from '@server/root/modules/story-workflow/chapter-concept-bank.service';
import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';

type DtoConstructor<T extends object> = new () => T;

@Injectable()
export class GptTaskDispatcherService {
  constructor(
    private readonly resources: StoryResourcesService,
    private readonly referenceRetrieval: StoryReferenceRetrievalService,
    private readonly conceptBank: ChapterConceptBankService,
    private readonly styleData: StoryResourcesDataAccess,
  ) {}

  private readonly handlers = {
    PREPARE_WRITING_TOOLSET: async (projectId, task) => {
      const payload = await this.validated(
        PrepareWritingToolsetDto,
        task.payload,
      );
      const [toolset, referenceRetrieval] = await Promise.all([
        this.resources.prepareToolset(projectId, payload),
        this.referenceRetrieval.retrieve(projectId, payload),
      ]);
      return { ...toolset, referenceRetrieval };
    },
    RETRIEVE_STORY_REFERENCES: async (projectId, task) => {
      const payload = await this.validated(
        PrepareWritingToolsetDto,
        task.payload,
      );
      return this.referenceRetrieval.retrieve(projectId, payload);
    },
    SEARCH_STORY_STYLES: async (projectId, task) => {
      const payload = await this.validated(SearchStylesDto, task.payload);
      return this.resources.searchStyles(
        projectId,
        payload.query,
        payload.kinds,
        payload.limit,
      );
    },
    LIST_STORY_STYLES: async (projectId, task) => {
      const payload = await this.validated(ListStoryResourcesDto, task.payload);
      return this.resources.listStyles(projectId, payload);
    },
    GET_STORY_IDEA_PAGE: async (projectId, task) => {
      const { id, contentOffset, maxChars, expectedRevision } = task.payload;
      if (typeof id !== 'string' || !id.trim())
        throw new BadRequestException('Invalid story idea reference');
      return this.resources.getIdea(projectId, id, {
        contentOffset: contentOffset as number | undefined,
        maxChars: maxChars as number | undefined,
        expectedRevision: expectedRevision as string | undefined,
      });
    },
    GET_STORY_MOTIF_PAGE: async (projectId, task) => {
      const { id, contentOffset, maxChars, expectedRevision } = task.payload;
      if (typeof id !== 'string' || !id.trim())
        throw new BadRequestException('Invalid story motif reference');
      return this.resources.getMotif(projectId, id, {
        contentOffset: contentOffset as number | undefined,
        maxChars: maxChars as number | undefined,
        expectedRevision: expectedRevision as string | undefined,
      });
    },
    GET_STORY_STYLE: async (projectId, task) => {
      const payload = await this.validated(
        StoryResourceReferenceDto,
        task.payload,
      );
      return this.resources.getStyle(projectId, payload.id);
    },
    GET_STORY_STYLE_CHUNK: async (projectId, task) => {
      const { id, offset = 0, maxChars = 10_000 } = task.payload;
      if (
        typeof id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/iu.test(id) ||
        typeof offset !== 'number' ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset > 1_000_000 ||
        typeof maxChars !== 'number' ||
        !Number.isInteger(maxChars) ||
        maxChars < 1 ||
        maxChars > 12_000
      ) {
        throw new BadRequestException({
          code: 'GPT_TASK_PAYLOAD_INVALID',
          error: 'Invalid project style text range.',
        });
      }
      const row = await this.styleData.getStyle(projectId, id);
      if (!row) {
        throw new BadRequestException({
          code: 'NOT_FOUND',
          error: 'Story style was not found.',
        });
      }
      const contentMd = row.instruction_md.slice(offset, offset + maxChars);
      const nextOffset = Math.min(
        offset + contentMd.length,
        row.instruction_md.length,
      );
      return {
        id: row.id,
        offset,
        contentMd,
        totalChars: row.instruction_md.length,
        nextOffset,
        hasMore: nextOffset < row.instruction_md.length,
      };
    },
    CREATE_PROJECT_STYLE: async (projectId, task) => {
      // The connected dispatch tool remains usable when the MCP tool catalog
      // is cached by a host. The author/project scope is resolved upstream.
      const { name, summary, instructionMd, tags } = task.payload;
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 160 ||
        typeof summary !== 'string' ||
        summary.length > 2048 ||
        typeof instructionMd !== 'string' ||
        !instructionMd.trim() ||
        !Array.isArray(tags) ||
        tags.length > 30 ||
        tags.some((tag) => typeof tag !== 'string' || tag.length > 80)
      ) {
        throw new BadRequestException({
          code: 'GPT_TASK_PAYLOAD_INVALID',
          error: 'Invalid project style payload.',
        });
      }
      return this.styleData.createProjectStyle(projectId, {
        name,
        summary,
        instructionMd,
        tags: tags as string[],
      });
    },
    REVIEW_CHAPTER_CONCEPT_BANK: async (projectId, task) => {
      const payload = await this.validated(
        ReviewChapterConceptBankDto,
        task.payload,
      );
      return this.conceptBank.review(projectId, payload);
    },
  } satisfies Record<
    GptTaskType,
    (projectId: string, task: GptTaskDispatchDto) => Promise<unknown>
  >;

  async dispatch(projectId: string, task: GptTaskDispatchDto) {
    if (!Object.prototype.hasOwnProperty.call(this.handlers, task.type)) {
      return this.unsupportedTask(task.type);
    }
    return this.handlers[task.type](projectId, task);
  }

  private async validated<T extends object>(
    type: DtoConstructor<T>,
    payload: Record<string, unknown>,
  ): Promise<T> {
    const dto = plainToInstance(type, payload);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: false,
    });
    if (errors.length) {
      throw new BadRequestException({
        code: 'GPT_TASK_PAYLOAD_INVALID',
        error: 'Payload does not satisfy the selected GPT task contract.',
      });
    }
    return dto;
  }

  private unsupportedTask(type: string): never {
    throw new BadRequestException({
      code: 'GPT_TASK_TYPE_INVALID',
      error: `Unsupported GPT task type: ${type}`,
    });
  }
}
