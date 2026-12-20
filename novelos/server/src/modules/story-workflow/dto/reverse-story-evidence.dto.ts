import { IsIn, IsString, IsUUID, MaxLength } from 'class-validator';

export const REVERSE_CLAIM_KINDS = [
  'EXPLICIT_FACT',
  'CHARACTER_CLAIM',
  'INFERENCE',
  'CONTRADICTION',
] as const;

export class ReverseStoryEvidenceDto {
  @IsUUID('4')
  chapterDocumentId!: string;

  @IsUUID('4')
  originalVersionId!: string;

  @IsString()
  @MaxLength(2000)
  excerpt!: string;

  @IsIn(REVERSE_CLAIM_KINDS)
  claimKind!: (typeof REVERSE_CLAIM_KINDS)[number];
}
