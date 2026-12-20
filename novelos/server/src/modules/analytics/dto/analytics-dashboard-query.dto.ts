import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsOptional } from 'class-validator';

export class AnalyticsDashboardQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsIn([7, 30, 90])
  days?: number;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
