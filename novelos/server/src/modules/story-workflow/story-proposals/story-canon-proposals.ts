import type { CreateCanonDocumentProposalDto } from '@server/root/modules/story-workflow/dto/create-canon-document-proposal.dto';
import type { CreateCanonProposalDto } from '@server/root/modules/story-workflow/dto/create-canon-proposal.dto';
import type { CreateEntityProposalDto } from '@server/root/modules/story-workflow/dto/create-entity-proposal.dto';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { verifiedReverseEvidence } from '@server/root/modules/story-workflow/story-proposals/story-outline-verify';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import {
  assertCurrentBase,
  entityReviewType,
  requireCurrentKnowledge,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-guards';
import {
  auditProposal,
  runIdempotent,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-idempotency';
import {
  resultId,
  slugify,
  withReverseEvidence,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export function createCanon(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateCanonProposalDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createCanonProposal',
    async (project) => {
      const knowledgeVersion = requireCurrentKnowledge(
        project.active_knowledge_version,
        dto.knowledgeVersion,
      );
      const reverseEvidence = await verifiedReverseEvidence(
        deps,
        project.id,
        dto.reverseEvidence,
      );
      const existing = await deps.records.getDocument(project.id, dto.targetId);
      const documentType = existing?.document.document_type ?? 'CANON';
      if (!['CANON', 'CHARACTER_REFERENCE'].includes(documentType)) {
        throw storyError(
          'VALIDATION_ERROR',
          'createCanonProposal can only revise CANON or CHARACTER_REFERENCE documents',
        );
      }
      assertCurrentBase(
        existing?.version.id ?? null,
        existing?.document.sync_revision ?? null,
        dto.baseVersionId,
        dto.baseOwnerRevision,
      );
      const result = await deps.records.createDocumentProposal({
        projectId: project.id,
        documentType,
        slug: existing?.document.slug ?? slugify(dto.targetId),
        title: dto.title,
        contentMd: dto.proposedContentMd,
        contentJson: withReverseEvidence(dto.proposedData, reverseEvidence),
        baseVersionId: dto.baseVersionId ?? null,
        baseOwnerRevision: dto.baseOwnerRevision ?? null,
        knowledgeVersion,
        reviewType: 'CANON_PROPOSAL',
        summary: dto.reason,
        metadata: {
          ...(existing?.document.metadata_json ?? {}),
          externalId: dto.targetId,
          ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
        },
      });
      await deps.resources.attachValidatedUsage(
        projectRef,
        'DOCUMENT_VERSION',
        resultId(result, 'versionId'),
        dto.usedResources,
      );
      await auditProposal(deps.projects, project.id, 'canon-proposal', result);
      return result;
    },
  );
}

export function createCanonDocument(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateCanonDocumentProposalDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createCanonDocumentProposal',
    async (project) => {
      const knowledgeVersion = requireCurrentKnowledge(
        project.active_knowledge_version,
        dto.knowledgeVersion,
      );
      const reverseEvidence = await verifiedReverseEvidence(
        deps,
        project.id,
        dto.reverseEvidence,
      );
      const sourcePath = dto.sourcePath.trim();
      const slug = slugify(sourcePath.replace(/\.md$/iu, ''));
      const collision = await deps.records.findCanonDocumentTarget(
        project.id,
        sourcePath,
        slug,
      );
      if (collision) {
        throw storyError(
          'CANON_DOCUMENT_TARGET_CONFLICT',
          'A canon document already owns the requested source path or canonical slug.',
          {
            existingDocumentId: collision.document.id,
            existingSlug: collision.document.slug,
            existingSourcePath:
              collision.document.metadata_json?.sourcePath ?? null,
            conflictOn: collision.match,
            targetSourcePath: sourcePath,
            requiredNextAction:
              'read the existing canon owner and use createCanonProposal to revise it',
          },
        );
      }
      const result = await deps.records.createDocumentProposal({
        projectId: project.id,
        documentType: 'CANON',
        slug,
        title: dto.title,
        contentMd: dto.proposedContentMd,
        contentJson: withReverseEvidence(dto.proposedData, reverseEvidence),
        baseVersionId: null,
        baseOwnerRevision: null,
        knowledgeVersion,
        reviewType: 'CANON_PROPOSAL',
        summary: dto.reason,
        metadata: {
          externalId: slug,
          sourcePath,
          ...(dto.ownerScope ? { ownerScope: dto.ownerScope } : {}),
          ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
        },
      });
      await deps.resources.attachValidatedUsage(
        projectRef,
        'DOCUMENT_VERSION',
        resultId(result, 'versionId'),
        dto.usedResources,
      );
      await auditProposal(
        deps.projects,
        project.id,
        'canon-document-proposal',
        result,
      );
      return result;
    },
  );
}

export function createEntity(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateEntityProposalDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createEntityProposal',
    async (project) => {
      const knowledgeVersion = requireCurrentKnowledge(
        project.active_knowledge_version,
        dto.knowledgeVersion,
      );
      const reverseEvidence = await verifiedReverseEvidence(
        deps,
        project.id,
        dto.reverseEvidence,
      );
      const existing = await deps.records.getEntity(
        project.id,
        dto.targetEntityId,
      );
      if (!existing) {
        const reuseCandidate = await deps.records.getEntity(
          project.id,
          dto.canonicalName,
        );
        if (reuseCandidate) {
          throw storyError(
            'VALIDATION_ERROR',
            'REUSE_BEFORE_INVENT: an existing story resource matches this canonical name',
            {
              reuseCandidate: {
                id: reuseCandidate.entity.id,
                slug: reuseCandidate.entity.slug,
                name: reuseCandidate.entity.canonical_name,
                type: reuseCandidate.entity.entity_type,
              },
            },
          );
        }
      }
      assertCurrentBase(
        existing?.version.id ?? null,
        existing?.entity.sync_revision ?? null,
        dto.baseVersionId,
        dto.baseOwnerRevision,
      );
      const result = await deps.records.createEntityProposal({
        projectId: project.id,
        entityType: dto.entityType.toUpperCase(),
        slug: existing?.entity.slug ?? slugify(dto.targetEntityId),
        canonicalName: existing?.entity.canonical_name ?? dto.canonicalName,
        data: withReverseEvidence(dto.proposedData, reverseEvidence) ?? {},
        contentMd: dto.proposedContentMd ?? existing?.version.content_md,
        baseVersionId: dto.baseVersionId ?? null,
        baseOwnerRevision: dto.baseOwnerRevision ?? null,
        knowledgeVersion,
        reviewType: entityReviewType(dto.entityType),
        summary: dto.reason,
        metadata: {
          ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
        },
      });
      await deps.resources.attachValidatedUsage(
        projectRef,
        'ENTITY_VERSION',
        resultId(result, 'versionId'),
        dto.usedResources,
      );
      await auditProposal(deps.projects, project.id, 'entity-proposal', result);
      return result;
    },
  );
}
