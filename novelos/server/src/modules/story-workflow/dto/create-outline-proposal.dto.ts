import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ReverseStoryEvidenceDto } from '@server/root/modules/story-workflow/dto/reverse-story-evidence.dto';
import { NodeSkillDeclarationDto } from '@server/root/modules/story-workflow/dto/node-skill-declaration.dto';

export class CreateOutlineProposalDto {
  @IsString()
  @MaxLength(160)
  outlineId!: string;

  @IsOptional()
  @IsIn(['ARC_OUTLINE', 'CHAPTER_OUTLINE'])
  outlineType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  resolutionLevel?: number;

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
  @IsObject({ each: true })
  outlineUnits?: Record<string, unknown>[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => NodeSkillDeclarationDto)
  nodeSkillProvenance?: NodeSkillDeclarationDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReverseStoryEvidenceDto)
  reverseEvidence?: ReverseStoryEvidenceDto[];

  @IsOptional()
  @IsUUID('4')
  inheritValidationManifestFrom?: string;

  @IsString()
  @MaxLength(4000)
  summary!: string;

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
}
