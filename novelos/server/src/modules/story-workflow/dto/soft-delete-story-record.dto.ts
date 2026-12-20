import { IsIn, IsString, IsUUID, MaxLength } from 'class-validator';

export const STORY_TRASH_TARGET_TYPES = [
  'DOCUMENT',
  'ENTITY',
  'IDEA',
  'MOTIF',
  'SKILL',
] as const;

export type StoryTrashTargetType = (typeof STORY_TRASH_TARGET_TYPES)[number];

export class SoftDeleteStoryRecordDto {
  @IsIn(STORY_TRASH_TARGET_TYPES)
  targetType!: StoryTrashTargetType;

  @IsUUID('4')
  targetId!: string;

  @IsString()
  @MaxLength(500)
  reason!: string;
}
