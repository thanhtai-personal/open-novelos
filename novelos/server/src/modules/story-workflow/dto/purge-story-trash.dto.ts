import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class PurgeStoryTrashDto {
  @IsBoolean()
  confirm!: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
