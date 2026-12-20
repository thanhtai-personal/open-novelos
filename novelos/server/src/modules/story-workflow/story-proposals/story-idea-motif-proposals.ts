import type { CreateIdeaDto } from '@server/root/modules/story-workflow/dto/create-idea.dto';
import type { CreateMotifProposalDto } from '@server/root/modules/story-workflow/dto/create-motif-proposal.dto';
import type { UpdateIdeaDto } from '@server/root/modules/story-workflow/dto/update-idea.dto';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import { requireCurrentKnowledge } from '@server/root/modules/story-workflow/story-proposals/story-proposal-guards';
import {
  auditProposal,
  runIdempotent,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-idempotency';
import {
  resultId,
  slugify,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export function createIdea(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateIdeaDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createIdea',
    async (project) => {
      const result = await deps.records.createIdeaProposal({
        projectId: project.id,
        title: dto.title,
        summary: dto.summary,
        contentMd: dto.contentMd,
        priority: dto.priority,
        tags: dto.tags,
        origin: dto.origin,
      });
      await deps.resources.attachValidatedUsage(
        projectRef,
        'IDEA',
        resultId(result, 'ideaId'),
        dto.usedResources,
      );
      await auditProposal(deps.projects, project.id, 'idea-proposal', result);
      return result;
    },
  );
}

export function updateIdea(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: UpdateIdeaDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'updateIdea',
    async (project) => {
      requireCurrentKnowledge(
        project.active_knowledge_version,
        dto.knowledgeVersion,
      );
      const result = await deps.records.updateIdea({
        projectId: project.id,
        ideaId: dto.targetIdeaId,
        expectedRevision: dto.expectedRevision,
        tags: dto.tags,
        title: dto.title,
        summary: dto.summary,
        contentMd: dto.contentMd,
      });
      await deps.projects.auditGpt(
        project.id,
        'story.gpt.idea.update',
        'IDEA',
        dto.targetIdeaId,
        {
          ...result,
          reason: dto.reason,
          expectedRevision: dto.expectedRevision,
        },
      );
      return result;
    },
  );
}

export function createMotif(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateMotifProposalDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createMotifProposal',
    async (project) => {
      const slug = slugify(dto.name);
      const result = await deps.records.createMotifProposal({
        projectId: project.id,
        sourceKey: `motif.${slug}`,
        sourceRef: `motifs/${slug}.md`,
        name: dto.name,
        summary: dto.summary,
        descriptionMd: dto.descriptionMd,
        category: dto.category?.trim().toUpperCase(),
        tags: dto.tags,
        applicableContexts: dto.applicableContexts,
        avoidContexts: dto.avoidContexts,
      });
      await auditProposal(deps.projects, project.id, 'motif-proposal', result);
      return result;
    },
  );
}

export function createProjectMotif(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateMotifProposalDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createProjectMotif',
    async (project) => {
      const slug = slugify(dto.name);
      const result = await deps.records.createProjectMotif({
        projectId: project.id,
        sourceKey: `motif.${slug}`,
        sourceRef: `motifs/${slug}.md`,
        name: dto.name,
        summary: dto.summary,
        descriptionMd: dto.descriptionMd,
        category: dto.category?.trim().toUpperCase(),
        tags: dto.tags,
        applicableContexts: dto.applicableContexts,
        avoidContexts: dto.avoidContexts,
      });
      await deps.projects.auditGpt(
        project.id,
        'story.gpt.project-motif.create',
        'MOTIF',
        resultId(result, 'motifId'),
        result,
      );
      return result;
    },
  );
}

export async function revisionTargetDocumentType(
  deps: StoryProposalDeps,
  projectId: string,
  targetDocumentId: string,
): Promise<string> {
  const existing = await deps.records.getDocument(
    projectId,
    targetDocumentId,
    true,
  );
  if (!existing)
    throw storyError('NOT_FOUND', 'Revision target document was not found');
  return existing.document.document_type;
}
