import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { AuthorCreativeDirection } from '@server/root/modules/story-workflow/author-creative-direction.policy';
import { NodeSkillDeclarationDto } from '@server/root/modules/story-workflow/dto/node-skill-declaration.dto';

export class CreateRevisionDto {
  @IsOptional()
  @IsIn(['ARC_OUTLINE', 'CHAPTER_OUTLINE', 'CHAPTER'])
  targetDocumentType?: 'ARC_OUTLINE' | 'CHAPTER_OUTLINE' | 'CHAPTER';

  @IsOptional()
  @IsIn(['CURRENT', 'APPROVED'])
  chapterBranch?: 'CURRENT' | 'APPROVED';

  @IsString()
  @MaxLength(160)
  targetDocumentId!: string;

  @IsString()
  @MaxLength(300)
  title!: string;

  @IsString()
  @MaxLength(900000)
  contentMd!: string;

  @IsOptional()
  @IsObject()
  contentJson?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => NodeSkillDeclarationDto)
  nodeSkillProvenance?: NodeSkillDeclarationDto[];

  @IsOptional()
  @IsObject()
  worldDelta?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  proseReview?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  authorDirection?: AuthorCreativeDirection;

  @IsString()
  @MaxLength(4000)
  summary!: string;

  @IsString()
  baseVersionId!: string;

  @IsInt()
  @Min(1)
  baseOwnerRevision!: number;

  @IsString()
  @MaxLength(80)
  knowledgeVersion!: string;

  @IsOptional()
  @IsObject()
  usedResources?: Record<string, unknown>;
}
