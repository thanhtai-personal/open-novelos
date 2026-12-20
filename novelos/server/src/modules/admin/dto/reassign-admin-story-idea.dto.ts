import { IsUUID } from 'class-validator';

export class ReassignAdminStoryIdeaDto {
  @IsUUID('4')
  projectId!: string;
}
