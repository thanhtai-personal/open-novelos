import { IsUUID } from 'class-validator';

export class ActivateChapterPublicDto {
  @IsUUID()
  publicVersionId!: string;
}
