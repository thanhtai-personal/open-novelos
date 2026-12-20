import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class BindNotionProjectDto {
  @IsUUID()
  pageId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  pageTitle!: string;
}
