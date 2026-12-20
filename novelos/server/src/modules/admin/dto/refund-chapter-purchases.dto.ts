import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RefundChapterPurchasesDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
