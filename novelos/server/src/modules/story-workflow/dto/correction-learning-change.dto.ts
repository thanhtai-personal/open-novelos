import { IsString, MaxLength } from 'class-validator';

export class CorrectionLearningChangeDto {
  @IsString()
  @MaxLength(100)
  type!: string;

  @IsString()
  @MaxLength(2000)
  location!: string;

  @IsString()
  @MaxLength(4000)
  before!: string;

  @IsString()
  @MaxLength(4000)
  after!: string;

  @IsString()
  @MaxLength(2000)
  reason!: string;
}
