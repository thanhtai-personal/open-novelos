import { IsUUID } from 'class-validator';

export class FinalizeSyncRecordUploadDto {
  @IsUUID()
  uploadId!: string;

  @IsUUID()
  syncId!: string;
}
