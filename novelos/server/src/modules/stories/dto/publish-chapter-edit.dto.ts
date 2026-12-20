import { IsUUID } from 'class-validator';

export class PublishChapterEditDto {
  @IsUUID()
  editVersionId!: string;
}
