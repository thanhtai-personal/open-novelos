import {
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UploadSyncRecordChunkDto {
  @IsUUID()
  uploadId!: string;

  @IsUUID()
  syncId!: string;

  @IsInt()
  @Min(0)
  @Max(255)
  chunkIndex!: number;

  @IsInt()
  @Min(1)
  @Max(256)
  totalChunks!: number;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/u)
  payloadHash!: string;

  @IsString()
  @MaxLength(70_000)
  @Matches(/^[A-Za-z0-9+/]*={0,2}$/u)
  chunkBase64!: string;
}
