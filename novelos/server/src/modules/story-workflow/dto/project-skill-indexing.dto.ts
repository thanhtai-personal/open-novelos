import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsString,
  MaxLength,
} from 'class-validator';

export const PROJECT_SKILL_CATEGORIES = [
  'ARC_OUTLINE',
  'CHAPTER_OUTLINE',
  'CHAPTER_WRITING',
  'CONTINUITY',
  'CRITIQUE',
  'IDEATION',
  'POV',
  'REVISION',
  'SCENE_WRITING',
  'STYLE',
  'XIANXIA_AUTHENTICITY',
] as const;

export const PROJECT_SKILL_TASK_TYPES = [
  'write_chapter',
  'prose_revise',
  'outline_edit',
  'outline_generation',
  'create_outline_proposal',
  'outline_revision',
  'outline_regeneration',
  'outline_rewrite',
  'create_revision',
  'chapter_list_edit',
  'chapter_map_generation',
  'canon_edit',
  'character_edit',
  'faction_edit',
  'audit_conflict',
  'writing_feedback',
  'skill_update',
  'research_lookup',
] as const;

export class ProjectSkillIndexingDto {
  @IsIn(PROJECT_SKILL_CATEGORIES)
  category!: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  keywords!: string[];

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  triggerPhrases!: string[];

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(160, { each: true })
  negativeTriggers!: string[];

  @IsArray()
  @ArrayMaxSize(20)
  @IsIn(PROJECT_SKILL_TASK_TYPES, { each: true })
  taskTypes!: string[];

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  writingFacets!: string[];
}
