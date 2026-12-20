import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class SignInDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @Matches(/^(?:[^\s@]+@[^\s@]+\.[^\s@]+|[a-z][a-z0-9_]{2,31})$/iu)
  identifier?: string;

  @IsString()
  @MinLength(8)
  password!: string;
}
