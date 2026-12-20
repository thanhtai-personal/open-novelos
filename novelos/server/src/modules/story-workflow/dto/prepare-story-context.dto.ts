import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type { AuthorCreativeDirection } from '@server/root/modules/story-workflow/author-creative-direction.policy';

export class PrepareStoryContextDto {
  @IsOptional()
  @IsObject()
  authorDirection?: AuthorCreativeDirection;

  @IsString()
  @MaxLength(80)
  taskType!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  chapterId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  parentStableId?: string;

  @IsOptional()
  @IsIn(['CURRENT', 'APPROVED'])
  chapterBranch?: 'CURRENT' | 'APPROVED';

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  query?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  outputLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  conversationLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  authorLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  projectDefaultLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  projectStyleProfile?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  targetDocumentType?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  povCharacterIds?: string[];
}
