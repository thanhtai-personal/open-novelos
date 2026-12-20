import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class DeleteSyncRecordDto {
  @IsUUID()
  syncId!: string;

  @IsIn(['DOCUMENT', 'ENTITY', 'IDEA', 'MOTIF', 'SKILL', 'PROJECT_DATA'])
  recordType!:
    | 'DOCUMENT'
    | 'ENTITY'
    | 'IDEA'
    | 'MOTIF'
    | 'SKILL'
    | 'PROJECT_DATA';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedRevision?: number;
}
