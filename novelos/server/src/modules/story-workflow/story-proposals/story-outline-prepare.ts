import type { CreateOutlineProposalDto } from '@server/root/modules/story-workflow/dto/create-outline-proposal.dto';
import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { validateOutlineChapterSpan } from '@server/root/modules/story-workflow/outline-chapter-span.policy';
import {
  canonicalOutlineResolution,
  outlineUnitsDepth,
} from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { inheritedOutlineValidationManifest } from '@server/root/modules/story-workflow/story-proposals/story-outline-graph-links';
import { resolveChapterMapArcSource } from '@server/root/modules/story-workflow/story-proposals/story-outline-prepare-arc';
import { prepareOutlineCanonEvidence } from '@server/root/modules/story-workflow/story-proposals/story-outline-prepare-canon';
import {
  resolveOutlineRefinementsAndAncestry,
  resolveOutlineUnitRefinements,
} from '@server/root/modules/story-workflow/story-proposals/story-outline-prepare-lineage';
import { prepareOutlineUnits } from '@server/root/modules/story-workflow/story-proposals/story-outline-prepare-units';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import {
  assertCurrentBase,
  metadataString,
  requireCurrentKnowledge,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-guards';
import type {
  AiReadSession,
  OutlineProposalWarning,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import {
  slugify,
  withReverseEvidence,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export async function prepareOutlineCandidate(
  deps: StoryProposalDeps,
  project: Awaited<ReturnType<StoryProjectDataAccess['resolve']>>,
  dto: CreateOutlineProposalDto,
  readSession?: AiReadSession,
) {
  const warnings: OutlineProposalWarning[] = [];
  const knowledgeVersion = requireCurrentKnowledge(
    project.active_knowledge_version,
    dto.knowledgeVersion,
  );
  const inheritedManifest = dto.inheritValidationManifestFrom
    ? await inheritedOutlineValidationManifest(
        deps,
        project.id,
        dto.outlineId,
        dto.inheritValidationManifestFrom,
      )
    : {};
  const resolution = canonicalOutlineResolution(dto.resolutionLevel);
  if (!resolution) {
    throw storyError(
      'OUTLINE_LEVEL_SEMANTIC_MISMATCH',
      'Outline proposals require an explicit semantic resolutionLevel from 1 to N, with N capped at 7; graph depth is not a resolution level',
      {
        expected: 'resolutionLevel: 1..N where N <= 7',
        received: dto.resolutionLevel ?? null,
        adaptiveRange: { min: 1, max: 7 },
        compatibilityResolutionNames: [
          'macro_story_direction',
          'major_arcs',
          'event_sequences',
          'chapter_scale_beats',
          'chapter_map',
          'deep_refinement',
          'final_refinement',
        ],
        note: 'Compatibility names do not assign a fixed story role to a numeric level. AI decides after live evidence whether another semantic level is needed; plannedResolutionDepth is only an AI forecast, while the server enforces objective validity and the L7 ceiling.',
      },
    );
  }
  const plannedResolutionDepth = dto.contentJson?.plannedResolutionDepth;
  if (
    plannedResolutionDepth !== undefined &&
    (!Number.isInteger(plannedResolutionDepth) ||
      Number(plannedResolutionDepth) < resolution.resolutionLevel ||
      Number(plannedResolutionDepth) > 7)
  ) {
    throw storyError(
      'OUTLINE_PLANNED_DEPTH_INVALID',
      'plannedResolutionDepth must be an integer from the current resolutionLevel through 7.',
      {
        resolutionLevel: resolution.resolutionLevel,
        received: plannedResolutionDepth,
        rule: 'plannedResolutionDepth is an optional AI forecast, not a quota. AI may revise it after each completed level using refreshed live evidence. Split scope instead of using L8+.',
      },
    );
  }
  const existing = await deps.records.getDocument(project.id, dto.outlineId);
  assertCurrentBase(
    existing?.version.id ?? null,
    existing?.document.sync_revision ?? null,
    dto.baseVersionId,
    dto.baseOwnerRevision,
  );
  const existingResolutionLevel = Number(
    existing?.version.content_json?.resolutionLevel ?? 0,
  );
  if (
    existing &&
    existingResolutionLevel &&
    existingResolutionLevel !== resolution.resolutionLevel
  ) {
    throw storyError(
      'OUTLINE_LEVEL_REQUIRES_NEW_NODE',
      'Changing semantic outline level creates a new outline node; it cannot revise the owner from another level.',
      {
        outlineId: dto.outlineId,
        existingResolutionLevel,
        requestedResolutionLevel: resolution.resolutionLevel,
        requiredNextAction: `create a new L${resolution.resolutionLevel} outlineId that refines the approved L${resolution.resolutionLevel - 1} node`,
      },
    );
  }
  const documentType = dto.outlineType ?? 'CHAPTER_OUTLINE';
  const {
    sourceOutlineVersionId,
    chapterMapDocuments,
    expectedParentResolutionLevel,
  } = await resolveChapterMapArcSource(
    deps,
    project,
    dto,
    resolution,
    documentType,
    warnings,
  );
  const {
    refinements,
    outlineUnits: preparedOutlineUnits,
    graphLinks,
  } = await prepareOutlineUnits(
    deps,
    project,
    dto,
    documentType,
    resolution,
    expectedParentResolutionLevel,
    readSession,
    warnings,
  );
  const outlineUnits = await resolveOutlineUnitRefinements(
    deps,
    project,
    preparedOutlineUnits,
    resolution,
    expectedParentResolutionLevel,
    warnings,
  );
  const resolvedRefinements = await resolveOutlineRefinementsAndAncestry(
    deps,
    project,
    refinements,
    documentType,
    sourceOutlineVersionId,
    chapterMapDocuments,
    resolution,
    outlineUnits,
    warnings,
  );
  const contentWithInheritedManifest = {
    ...inheritedManifest,
    ...(dto.contentJson ?? {}),
  };
  const { currentCanon, reverseEvidence } = await prepareOutlineCanonEvidence(
    deps,
    project,
    dto,
    contentWithInheritedManifest,
    resolvedRefinements,
    existing,
    outlineUnits,
    // prepareOutlineUnits returns graphLinks whose outlineUnits is null when
    // there are no units; prepareOutlineCanonEvidence only reads the link
    // ids, so normalize the null to [] at this boundary (as the original
    // code guarded outlineUnits with ?? [] at its use sites).
    { ...graphLinks, outlineUnits: graphLinks.outlineUnits ?? [] },
    readSession,
    warnings,
  );
  const spanIssue = validateOutlineChapterSpan(
    documentType,
    outlineUnits ?? [],
    contentWithInheritedManifest,
  );
  if (spanIssue)
    warnings.push({
      ...spanIssue,
      severity: 'ADVISORY',
      requiredNextAction: String(
        spanIssue.details.requiredNextAction ??
          'Review this outline milestone for causal movement.',
      ),
    });
  // Keep unresolved declarations in diagnostics, never in fields projected
  // into verified graph edges.
  const safeContent = { ...contentWithInheritedManifest };
  delete safeContent.refinesFrom;
  delete safeContent.sourceOutlineVersionId;
  const contentJson = withReverseEvidence(
    {
      ...safeContent,
      ...(warnings.length ? { creativeDiagnostics: warnings } : {}),
      canonCoverage: currentCanon.coverage,
      ...resolution,
      resolutionPolicyVersion: 3,
      ...(resolvedRefinements.length
        ? { refinesFrom: resolvedRefinements }
        : {}),
      ...(sourceOutlineVersionId ? { sourceOutlineVersionId } : {}),
      ...(graphLinks.graphSnapshotId
        ? { outlineGraphLinksPolicyVersion: 1 }
        : {}),
      ...(outlineUnits
        ? {
            outlineUnits,
            ...(documentType === 'ARC_OUTLINE'
              ? { outlineDepth: outlineUnitsDepth(outlineUnits) }
              : {}),
          }
        : {}),
    },
    reverseEvidence,
  );
  const slug = existing?.document.slug ?? slugify(dto.outlineId);
  const sourcePath =
    metadataString(existing?.document.metadata_json, 'sourcePath') ??
    `outlines/${slug}.md`;
  return {
    knowledgeVersion,
    existing,
    documentType,
    contentJson,
    sourcePath,
    slug,
    resolutionLevel: resolution.resolutionLevel,
    resolutionName: resolution.resolutionName,
    warnings,
  };
}
