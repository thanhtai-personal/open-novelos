import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ReverseStoryEvidenceDto } from '@server/root/modules/story-workflow/dto/reverse-story-evidence.dto';
import { IsStoryTags } from '@server/root/modules/story-workflow/story-tags.util';

const CANON_SOURCE_PATH =
  /^canon\/(?:[\p{L}\p{N}_-][\p{L}\p{N}._-]*\/)*[\p{L}\p{N}_-][\p{L}\p{N}._-]*\.md$/u;

export class CreateCanonDocumentProposalDto {
  @IsString()
  @MaxLength(1000)
  @Matches(CANON_SOURCE_PATH, {
    message:
      'sourcePath must be a relative canon/*.md path without empty, dot, or parent segments',
  })
  sourcePath!: string;

  @IsString()
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  ownerScope?: string;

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
