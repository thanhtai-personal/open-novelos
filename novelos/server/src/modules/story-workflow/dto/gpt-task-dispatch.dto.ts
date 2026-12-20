import { IsIn, IsObject } from 'class-validator';

export const GPT_TASK_TYPES = [
  'PREPARE_WRITING_TOOLSET',
  'RETRIEVE_STORY_REFERENCES',
  'SEARCH_STORY_STYLES',
  'LIST_STORY_STYLES',
  'GET_STORY_STYLE',
  'GET_STORY_IDEA_PAGE',
  'GET_STORY_MOTIF_PAGE',
  'GET_STORY_STYLE_CHUNK',
  'CREATE_PROJECT_STYLE',
  'REVIEW_CHAPTER_CONCEPT_BANK',
] as const;

export type GptTaskType = (typeof GPT_TASK_TYPES)[number];

export class GptTaskDispatchDto {
  @IsIn(GPT_TASK_TYPES)
  type!: GptTaskType;

  @IsObject()
  payload!: Record<string, unknown>;
}
