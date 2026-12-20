import { IsString, MaxLength, MinLength } from 'class-validator';

export class UpsertAiProjectCredentialDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  apiKey!: string;
}
