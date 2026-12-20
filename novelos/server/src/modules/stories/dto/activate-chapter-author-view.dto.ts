import { IsUUID } from 'class-validator';
export class ActivateChapterAuthorViewDto {
  @IsUUID()
  versionId!: string;
}
