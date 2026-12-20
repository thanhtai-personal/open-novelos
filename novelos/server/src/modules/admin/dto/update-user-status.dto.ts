import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateUserStatusDto {
  @IsIn(['active', 'locked', 'disabled'])
  status!: 'active' | 'locked' | 'disabled';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
