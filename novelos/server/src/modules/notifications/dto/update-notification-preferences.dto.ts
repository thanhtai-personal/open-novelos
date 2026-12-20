import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  newChapterEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  audioEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  promotionEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  systemEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailNewChapterEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailTransactionEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailUnlockEnabled?: boolean;
}
