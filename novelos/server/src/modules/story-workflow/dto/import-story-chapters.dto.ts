import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { ImportStoryChapterDto } from '@server/root/modules/story-workflow/dto/import-story-chapter.dto';

export class ImportStoryChaptersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ImportStoryChapterDto)
  chapters!: ImportStoryChapterDto[];
}
