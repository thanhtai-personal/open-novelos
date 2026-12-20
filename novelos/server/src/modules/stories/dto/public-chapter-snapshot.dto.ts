import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PublicChapterSnapshotDto {
  @IsOptional()
  @IsUUID()
  documentId?: string;

  @IsOptional()
  @IsUUID()
  approvedVersionId?: string;

  @IsInt()
  @Min(1)
  number!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  // Cloud-approved version references are verified and loaded by the publishing
  // RPC, so their Markdown MUST NOT be sent to the browser just to publish.
  // Local prose publication still requires a nonempty content body.
  @ValidateIf(
    (chapter: PublicChapterSnapshotDto) =>
      !(chapter.documentId && chapter.approvedVersionId),
  )
  @IsString()
  @MinLength(1)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  excerpt?: string;
}
