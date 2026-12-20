import {
  IsDateString,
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

export class TrackAnalyticsEventDto {
  @IsString()
  @MaxLength(80)
  eventName!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  eventVersion?: number;

  @IsUUID('4')
  anonymousId!: string;

  @IsUUID('4')
  sessionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  projectId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  chapterId?: string;

  @IsIn(['web', 'api'])
  source!: string;

  @IsString()
  @MaxLength(500)
  route!: string;

  @IsOptional()
  @IsObject()
  properties?: Record<string, unknown>;

  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}
