import { IsDefined, IsObject, IsString, MaxLength } from 'class-validator';

export class StoryGraphNodeDto {
  @IsString()
  @MaxLength(300)
  id!: string;

  @IsString()
  @MaxLength(100)
  kind!: string;

  @IsString()
  @MaxLength(160)
  subtype!: string;

  @IsString()
  @MaxLength(1000)
  label!: string;

  @IsString()
  @MaxLength(100)
  status!: string;

  @IsObject()
  provenance!: Record<string, unknown>;

  @IsDefined()
  data!: unknown;
}
