import {
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class BeginStoryGraphSnapshotDto {
  @IsString()
  @MaxLength(80)
  schemaVersion!: string;

  @IsOptional()
  @IsISO8601()
  generatedAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  knowledgeVersion?: string | null;

  @IsString()
  @MaxLength(128)
  contentHash!: string;

  @IsInt()
  @Min(0)
  @Max(100_000)
  expectedNodeCount!: number;

  @IsInt()
  @Min(0)
  @Max(200_000)
  expectedEdgeCount!: number;

  @IsOptional()
  @IsObject()
  viewMeta?: Record<string, unknown>;
}
