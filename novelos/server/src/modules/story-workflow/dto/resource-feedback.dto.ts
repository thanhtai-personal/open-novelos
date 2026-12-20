import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export enum StoryResourceType {
  SKILL = 'SKILL',
  IDEA = 'IDEA',
  MOTIF = 'MOTIF',
  STYLE = 'STYLE',
}

export enum StoryResourceEffect {
  POSITIVE = 'POSITIVE',
  NEGATIVE = 'NEGATIVE',
  NEUTRAL = 'NEUTRAL',
  UNKNOWN = 'UNKNOWN',
}

export class ResourceFeedbackDto {
  @IsEnum(StoryResourceType)
  resourceType!: StoryResourceType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  resourceId!: string;

  @IsEnum(StoryResourceEffect)
  effect!: StoryResourceEffect;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  reasonCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
