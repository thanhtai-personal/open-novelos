import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const STORY_REFERENCE_STAGES = [
  'CONTEXT_COMPILE',
  'SCENE_PLANNER',
  'WRITER',
  'CRITIC',
  'REVISER',
] as const;

export type StoryReferenceStage = (typeof STORY_REFERENCE_STAGES)[number];

export class PrepareWritingToolsetDto {
  @IsString()
  @MaxLength(80)
  taskType!: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  outputLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  conversationLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  authorLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  projectDefaultLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  projectStyleProfile?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  targetDocumentType?: string;

  @IsString()
  @MaxLength(2000)
  query!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  storyId?: string;

  @IsOptional()
  @IsIn(STORY_REFERENCE_STAGES)
  stage?: StoryReferenceStage;

  @IsOptional()
  @IsString()
  @MaxLength(1200)
  sceneIntent?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  writingFacets?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  characters?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(800)
  setting?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  taxonomyKeys?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  indexTerms?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  facetKeys?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  chapterId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sceneId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  arcIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  entityIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  threadIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  capabilityIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  recentResourceIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(240, { each: true })
  recentUsage?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  excludeIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  intentionalRecurringMotifs?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  issueTypes?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(800)
  requestReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  referenceFingerprint?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  limit?: number;
}
