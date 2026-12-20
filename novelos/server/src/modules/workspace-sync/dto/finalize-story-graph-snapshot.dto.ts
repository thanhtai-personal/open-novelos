import { IsOptional, IsUUID } from 'class-validator';

export class FinalizeStoryGraphSnapshotDto {
  @IsOptional()
  @IsUUID()
  expectedActiveSnapshotId!: string | null;
}
