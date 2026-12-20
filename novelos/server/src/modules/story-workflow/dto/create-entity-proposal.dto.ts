import {
  IsObject,
  IsArray,
  ArrayMaxSize,
  IsOptional,
  IsInt,
  IsString,
  MaxLength,
  Matches,
  Min,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { Expose, Transform, Type } from 'class-transformer';
import { ReverseStoryEvidenceDto } from '@server/root/modules/story-workflow/dto/reverse-story-evidence.dto';
import { IsStoryTags } from '@server/root/modules/story-workflow/story-tags.util';

const CHARACTER_SOURCE_PATH =
  /^characters\/(?:[\p{L}\p{N}_-][\p{L}\p{N}._-]*\/)*[\p{L}\p{N}_-][\p{L}\p{N}._-]*\.md$/u;

@ValidatorConstraint({ name: 'entityProposalContent', async: false })
class EntityProposalContentConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    const dto = args.object as CreateEntityProposalDto;
    const hasMarkdown =
      typeof dto.proposedContentMd === 'string' &&
      dto.proposedContentMd.trim().length > 0;

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return false;
    }

    return Object.keys(value).length > 0 || hasMarkdown;
  }

  defaultMessage(): string {
    return 'proposedData must be a non-empty object, or proposedContentMd must contain markdown';
  }
}

export class CreateEntityProposalDto {
  @IsString()
  @MaxLength(80)
  entityType!: string;

  // Existing-owner updates supply targetEntityId. New owners omit it and use
  // canonicalName as the stable identity/slug seed. Expose ensures the transform
  // runs even when targetEntityId is absent from the input object.
  @Expose()
  @Transform(({ obj }) => obj.targetEntityId ?? obj.canonicalName)
  @IsString()
  @MaxLength(160)
  targetEntityId!: string;

  @IsString()
  @MaxLength(300)
  canonicalName!: string;

  @IsString()
  @MaxLength(4000)
  reason!: string;

  @Transform(({ obj, value }) => {
    const data =
      value && typeof value === 'object' && !Array.isArray(value)
        ? { ...(value as Record<string, unknown>) }
        : {};
    const sourcePath =
      typeof obj.sourcePath === 'string' ? obj.sourcePath.trim() : '';
    if (sourcePath) data.sourcePath = sourcePath;
    return data;
  })
  @Validate(EntityProposalContentConstraint)
  proposedData: Record<string, unknown> = {};

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ReverseStoryEvidenceDto)
  reverseEvidence?: ReverseStoryEvidenceDto[];

  @IsOptional()
  @IsString()
  @MaxLength(900000)
  proposedContentMd?: string;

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
  @IsString()
  @MaxLength(1000)
  @Matches(CHARACTER_SOURCE_PATH, {
    message:
      'sourcePath must be a relative characters/*.md path without empty, dot, or parent segments',
  })
  sourcePath?: string;

  @IsOptional()
  @IsObject()
  usedResources?: Record<string, unknown>;
}
