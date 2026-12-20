import {
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import type { ChapterOutlineLineage } from '@server/root/modules/story-workflow/chapter-outline-lineage.util';
import type { AuthorCreativeDirection } from '@server/root/modules/story-workflow/author-creative-direction.policy';

export class CreateChapterDraftDto {
  @IsString()
  @MaxLength(120)
  chapterId!: string;

  @IsString()
  @MaxLength(300)
  title!: string;

  @IsString()
  @MaxLength(900000)
  contentMd!: string;

  @IsString()
  @MaxLength(4000)
  summary!: string;

  @IsOptional()
  @IsObject()
  worldDelta?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  proseReview?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  authorDirection?: AuthorCreativeDirection;

  @IsOptional()
  @IsObject()
  outlineLineage?: ChapterOutlineLineage;

  @IsOptional()
  @IsString()
  baseVersionId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  baseOwnerRevision?: number;

  @IsString()
  @MaxLength(80)
  knowledgeVersion!: string;

  @IsOptional()
  @IsObject()
  usedResources?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedIds?: string[];
}
