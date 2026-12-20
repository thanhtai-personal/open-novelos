import { IsOptional, IsString, IsUUID } from 'class-validator';

export class UnlockChapterDto {
  @IsUUID()
  chapterId!: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
