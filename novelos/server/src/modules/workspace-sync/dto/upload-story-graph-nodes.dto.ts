import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { StoryGraphNodeDto } from '@server/root/modules/workspace-sync/dto/story-graph-node.dto';

export class UploadStoryGraphNodesDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => StoryGraphNodeDto)
  nodes!: StoryGraphNodeDto[];
}
