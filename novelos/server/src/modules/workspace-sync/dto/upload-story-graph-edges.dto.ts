import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { StoryGraphEdgeDto } from '@server/root/modules/workspace-sync/dto/story-graph-edge.dto';

export class UploadStoryGraphEdgesDto {
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => StoryGraphEdgeDto)
  edges!: StoryGraphEdgeDto[];
}
