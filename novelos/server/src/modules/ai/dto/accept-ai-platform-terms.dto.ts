import { IsBoolean, IsString, MaxLength } from 'class-validator';

export class AcceptAiPlatformTermsDto {
  @IsBoolean()
  accepted!: boolean;

  @IsString()
  @MaxLength(80)
  termsVersion!: string;
}
