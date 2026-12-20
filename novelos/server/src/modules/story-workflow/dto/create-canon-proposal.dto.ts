import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ReverseStoryEvidenceDto } from '@server/root/modules/story-workflow/dto/reverse-story-evidence.dto';
import { IsStoryTags } from '@server/root/modules/story-workflow/story-tags.util';

export class CreateCanonProposalDto {
  @IsString()
  @MaxLength(160)
  targetId!: string;

  @IsString()
  @MaxLength(300)
  title!: string;

  @IsString()
  @MaxLength(4000)
  reason!: string;

  @IsOptional()
  @IsObject()
  proposedData?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ReverseStoryEvidenceDto)
  reverseEvidence?: ReverseStoryEvidenceDto[];

  @IsString()
  @MaxLength(900000)
  proposedContentMd!: string;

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
  @IsStoryTags()
  tags?: string[];

  @IsOptional()
  @IsObject()
  usedResources?: Record<string, unknown>;
}
