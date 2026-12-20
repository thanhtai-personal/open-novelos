import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { PublicChapterSnapshotDto } from '@server/root/modules/stories/dto/public-chapter-snapshot.dto';

export class PublishStoryChaptersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10000)
  @ValidateNested({ each: true })
  @Type(() => PublicChapterSnapshotDto)
  chapters!: PublicChapterSnapshotDto[];
}
