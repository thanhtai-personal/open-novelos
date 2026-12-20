import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class BindGithubProjectDto {
  @IsInt()
  @Min(1)
  repositoryId!: number;

  @IsString()
  @MaxLength(255)
  branch!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  rootPath?: string;
}
