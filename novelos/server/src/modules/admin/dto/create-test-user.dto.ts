import { IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class CreateTestUserDto {
  @Matches(/^[a-z][a-z0-9_]{2,31}$/u)
  username!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString()
  displayName?: string;
}
