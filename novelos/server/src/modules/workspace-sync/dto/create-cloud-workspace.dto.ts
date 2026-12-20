import { IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';

export class CreateCloudWorkspaceDto {
  @IsString()
  @Length(1, 200)
  name!: string;

  @IsString()
  @Length(1, 180)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsOptional()
  @IsUUID()
  syncId?: string;
}
