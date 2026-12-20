import type { normalizeOutlineUnits } from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import {
  objectRecord,
  unverifiedOutlineReference,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export async function resolveOutlineGraphLinks(
  deps: StoryProposalDeps,
  projectId: string,
  outlineUnits: NonNullable<ReturnType<typeof normalizeOutlineUnits>>,
  requireActiveGraph: boolean,
) {
  const warnings: Array<{
    code: string;
    severity: 'WARNING' | 'ADVISORY';
    message: string;
    requiredNextAction: string;
    details?: Record<string, unknown>;
  }> = [];
  const indexed = outlineUnits.flatMap((unit, unitIndex) =>
    Array.isArray(unit.references)
      ? unit.references.map((reference, referenceIndex) => ({
          unitIndex,
          referenceIndex,
          reference: objectRecord(reference) ?? {},
        }))
      : [],
  );
  if (!deps.graphPlanner?.resolveOutlineReferences) {
    if (indexed.length || requireActiveGraph)
      warnings.push({
        code: 'GRAPH_COVERAGE_STALE',
        severity: 'WARNING',
        message: 'Story Graph link resolution is unavailable.',
        requiredNextAction:
          'Refresh the Story Graph and resolve the declared references when available.',
      });
    return {
      outlineUnits: outlineUnits.map((unit) =>
        Array.isArray(unit.references)
          ? {
              ...unit,
              references: unit.references.map(unverifiedOutlineReference),
            }
          : unit,
      ),
      anchorNodeIds: [] as string[],
      ownerIds: [] as string[],
      graphSnapshotId: null as string | null,
      warnings,
    };
  }
  const [documents, entities] = await Promise.all([
    deps.records.listActiveDocuments(projectId),
    deps.records.listActiveEntities(projectId),
  ]);
  const resolved = await deps.graphPlanner.resolveOutlineReferences(projectId, {
    references: indexed.map((item) => item.reference),
    documents,
    entities,
  });
  if (
    requireActiveGraph &&
    resolved.status !== 'ACTIVE' &&
    !resolved.issues.length
  ) {
    warnings.push({
      code: 'GRAPH_COVERAGE_STALE',
      severity: 'WARNING',
      message: 'The active Story Graph is unavailable.',
      requiredNextAction:
        'Refresh the Story Graph before relying on outline reference edges.',
    });
  }
  const unresolved = new Set(
    resolved.issues.map((issue) => issue.referenceIndex),
  );
  for (const issue of resolved.issues) {
    const declaration = indexed[issue.referenceIndex];
    warnings.push({
      code: issue.code,
      severity: 'WARNING',
      message: issue.message,
      requiredNextAction:
        'Search the current owner or resource, then update this reference with its exact identity.',
      details: declaration
        ? {
            stableId: outlineUnits[declaration.unitIndex].stableId,
            referenceIndex: declaration.referenceIndex,
          }
        : undefined,
    });
  }
  let sourceCursor = 0;
  let resolvedCursor = 0;
  const normalizedUnits = outlineUnits.map((unit) => {
    const referenceCount = Array.isArray(unit.references)
      ? unit.references.length
      : 0;
    const references = Array.isArray(unit.references)
      ? unit.references.map((reference) => {
          const next = unresolved.has(sourceCursor)
            ? unverifiedOutlineReference(reference)
            : resolved.references[resolvedCursor++];
          sourceCursor += 1;
          return next ?? unverifiedOutlineReference(reference);
        })
      : [];
    return referenceCount ? { ...unit, references } : unit;
  });
  return {
    outlineUnits: normalizedUnits,
    anchorNodeIds: [
      ...new Set(resolved.references.map((reference) => reference.graphNodeId)),
    ],
    ownerIds: [
      ...new Set(
        resolved.references.flatMap((reference) =>
          reference.ownerId ? [reference.ownerId] : [],
        ),
      ),
    ],
    graphSnapshotId: resolved.graphSnapshotId,
    warnings,
  };
}

export async function inheritedOutlineValidationManifest(
  deps: StoryProposalDeps,
  projectId: string,
  outlineId: string,
  versionId: string,
) {
  const source = await deps.records.getDocumentVersion(projectId, versionId);
  if (
    !source ||
    !['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(source.document.document_type)
  ) {
    throw storyError(
      'NOT_FOUND',
      'The validation manifest source version was not found in this project.',
    );
  }
  const target = await deps.records.getDocument(projectId, outlineId);
  if (!target || target.document.id !== source.document.id) {
    throw storyError(
      'VALIDATION_ERROR',
      'Validation manifests may only be inherited from another version of the same outline document.',
      {
        outlineId,
        sourceVersionId: versionId,
      },
    );
  }
  const prior = objectRecord(source.version.content_json);
  if (!prior || !objectRecord(prior.canonCoverage)) {
    throw storyError(
      'VALIDATION_ERROR',
      'The selected outline version has no canon coverage manifest to inherit.',
      {
        sourceVersionId: versionId,
        requiredField: 'contentJson.canonCoverage',
      },
    );
  }
  return Object.fromEntries(
    [
      'canonCoverage',
      'majorEventVerification',
      'majorEventVerifications',
      'chapterSpanEvidence',
      'ownerGuards',
    ]
      .filter((key) => prior[key] !== undefined)
      .map((key) => [key, prior[key]]),
  );
}
