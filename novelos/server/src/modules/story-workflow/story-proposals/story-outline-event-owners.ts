import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { isCanonRoutingDocument } from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import { metadataString } from '@server/root/modules/story-workflow/story-proposals/story-proposal-guards';

export function findMajorEventOwnerCandidates(
  events: string[],
  documents: Awaited<ReturnType<StoryRecordsDataAccess['listActiveDocuments']>>,
  entities: Awaited<ReturnType<StoryRecordsDataAccess['listActiveEntities']>>,
) {
  const normalizeEvent = (value: string) =>
    value
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/đ/giu, 'd')
      .toLocaleLowerCase('en-US')
      .replace(/[^a-z0-9]+/gu, ' ')
      .trim();
  const candidates = events.flatMap((event) => {
    const normalizedEvent = normalizeEvent(event);
    const terms = normalizedEvent
      .split(/\s+/u)
      .filter((term) => term.length > 2);
    const documentCandidates = documents.flatMap((row) => {
      if (
        row.document.document_type !== 'CANON' ||
        isCanonRoutingDocument(row.document.metadata_json)
      )
        return [];
      const sourcePath = metadataString(
        row.document.metadata_json,
        'sourcePath',
      );
      const searchable = normalizeEvent(
        [
          row.document.title,
          row.document.slug,
          sourcePath,
          row.version.content_md,
        ]
          .filter(Boolean)
          .join(' '),
      );
      if (
        !normalizedEvent ||
        !terms.length ||
        !terms.every((term) => searchable.includes(term))
      )
        return [];
      return [
        {
          event,
          candidate: {
            documentId: row.document.id,
            sourcePath: sourcePath ?? row.document.slug,
            title: row.document.title,
          },
          operation: {
            type: 'getStoryDocument',
            ownerId: row.document.id,
            documentId: sourcePath ?? row.document.id,
          },
        },
      ];
    });
    const entityCandidates = entities.flatMap((row) => {
      const sourcePath = metadataString(row.entity.metadata_json, 'sourcePath');
      const searchable = normalizeEvent(
        [
          row.entity.canonical_name,
          row.entity.slug,
          sourcePath,
          row.version.content_md,
        ]
          .filter(Boolean)
          .join(' '),
      );
      if (
        !normalizedEvent ||
        !terms.length ||
        !terms.every((term) => searchable.includes(term))
      )
        return [];
      return [
        {
          event,
          candidate: {
            entityId: row.entity.id,
            sourcePath: sourcePath ?? row.entity.slug,
            title: row.entity.canonical_name,
          },
          operation: {
            type: 'getStoryEntity',
            ownerId: row.entity.id,
            entityId: row.entity.id,
          },
        },
      ];
    });
    return [...documentCandidates, ...entityCandidates].slice(0, 5);
  });
  return candidates;
}
