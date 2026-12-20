import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpsertSyncRecordDto {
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

  @IsString()
  @MaxLength(120)
  subtype!: string;

  @IsString()
  @MaxLength(500)
  title!: string;

  @IsString()
  @MaxLength(2000)
  sourceRef!: string;

  @IsString()
  @MaxLength(2_000_000)
  contentMd!: string;

  @IsOptional()
  @IsObject()
  contentJson?: Record<string, unknown> | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  status?: string;

  /** Explicit author/admin action; ordinary saves always leave this false. */
  @IsOptional()
  @IsBoolean()
  upgradeVersion?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  expectedRevision?: number;
}
