import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class SettleChapterWorldStateDto {
  @IsString()
  @MaxLength(120)
  chapterId!: string;

  @IsString()
  @MaxLength(120)
  chapterVersionId!: string;

  @IsString()
  @MaxLength(80)
  knowledgeVersion!: string;

  @IsObject()
  worldDelta!: Record<string, unknown>;

  /** Set only when the author explicitly asks to refresh an existing chapter Timeline. */
  @IsOptional()
  @IsBoolean()
  refreshExistingTimeline?: boolean;
}
