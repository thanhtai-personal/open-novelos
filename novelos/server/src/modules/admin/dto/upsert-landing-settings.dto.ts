import { IsOptional, IsUrl } from 'class-validator';

export class UpsertLandingSettingsDto {
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  musicUrl?: string | null;
}
