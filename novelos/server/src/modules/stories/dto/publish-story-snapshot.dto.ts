import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PublicChapterSnapshotDto } from '@server/root/modules/stories/dto/public-chapter-snapshot.dto';

export class PublishStorySnapshotDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  summary!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  coverUrl!: string;

  @IsBoolean()
  showAiGeneratedLabel!: boolean;

  @IsInt()
  @Min(0)
  @Max(100)
  aiUsagePercent!: number;

  @IsArray()
  @ArrayMaxSize(10000)
  @ValidateNested({ each: true })
  @Type(() => PublicChapterSnapshotDto)
  chapters!: PublicChapterSnapshotDto[];
}
