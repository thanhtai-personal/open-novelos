import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class CommitWorkspaceSyncDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  changedCount?: number;
}
