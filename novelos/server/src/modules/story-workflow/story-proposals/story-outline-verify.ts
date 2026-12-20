import type { ReverseStoryEvidenceDto } from '@server/root/modules/story-workflow/dto/reverse-story-evidence.dto';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';

export async function verifiedReverseEvidence(
  deps: StoryProposalDeps,
  projectId: string,
  evidence?: ReverseStoryEvidenceDto[],
) {
  if (!evidence?.length) return null;
  const checked = await Promise.all(
    evidence.map(async (citation) => {
      const original = await deps.records.getDocumentVersion(
        projectId,
        citation.originalVersionId,
      );
      if (
        !original ||
        original.document.id !== citation.chapterDocumentId ||
        original.document.document_type !== 'CHAPTER' ||
        original.document.metadata_json?.importOriginalVersionId !==
          citation.originalVersionId ||
        original.version.version_kind !== 'RELEASE' ||
        original.version.created_by_type !== 'IMPORT' ||
        !citation.excerpt.trim() ||
        !original.version.content_md.includes(citation.excerpt)
      ) {
        throw storyError(
          'REVERSE_EVIDENCE_INVALID',
          'The cited passage must occur in the exact imported original chapter version.',
          {
            chapterDocumentId: citation.chapterDocumentId,
            originalVersionId: citation.originalVersionId,
          },
        );
      }
      return {
        ...citation,
        evidenceStatus: 'SOURCE_MATCHED' as const,
        interpretationStatus: 'UNVERIFIED' as const,
      };
    }),
  );
  return checked;
}
