import { Injectable, Logger, Optional } from '@nestjs/common';
import type { CreateCanonDocumentProposalDto } from '@server/root/modules/story-workflow/dto/create-canon-document-proposal.dto';
import type { CreateCanonProposalDto } from '@server/root/modules/story-workflow/dto/create-canon-proposal.dto';
import type { CreateChapterDraftDto } from '@server/root/modules/story-workflow/dto/create-chapter-draft.dto';
import type { CreateEntityProposalDto } from '@server/root/modules/story-workflow/dto/create-entity-proposal.dto';
import type { CreateIdeaDto } from '@server/root/modules/story-workflow/dto/create-idea.dto';
import type { CreateMotifProposalDto } from '@server/root/modules/story-workflow/dto/create-motif-proposal.dto';
import type { CreateOutlineProposalDto } from '@server/root/modules/story-workflow/dto/create-outline-proposal.dto';
import type { CreateRevisionDto } from '@server/root/modules/story-workflow/dto/create-revision.dto';
import type { UpdateIdeaDto } from '@server/root/modules/story-workflow/dto/update-idea.dto';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { StoryGraphReadPlannerService } from '@server/root/modules/story-workflow/story-graph-read-planner.service';
import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import {
  createCanon,
  createCanonDocument,
  createEntity,
} from '@server/root/modules/story-workflow/story-proposals/story-canon-proposals';
import { createChapter } from '@server/root/modules/story-workflow/story-proposals/story-chapter-create';
import {
  createIdea,
  createMotif,
  createProjectMotif,
  revisionTargetDocumentType,
  updateIdea,
} from '@server/root/modules/story-workflow/story-proposals/story-idea-motif-proposals';
import {
  createOutline,
  validateOutlineCandidate,
} from '@server/root/modules/story-workflow/story-proposals/story-outline-create';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import type { AiReadSession } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import { createRevision } from '@server/root/modules/story-workflow/story-proposals/story-revision-create';

@Injectable()
export class StoryProposalsService {
  private readonly deps: StoryProposalDeps;

  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly records: StoryRecordsDataAccess,
    private readonly resources: StoryResourcesService,
    private readonly worldState: StoryWorldStateService,
    @Optional() private readonly graphPlanner?: StoryGraphReadPlannerService,
  ) {
    this.deps = {
      projects: this.projects,
      records: this.records,
      resources: this.resources,
      worldState: this.worldState,
      graphPlanner: this.graphPlanner,
      projectionLogger: this.projectionLogger,
    };
  }

  private readonly projectionLogger = new Logger(StoryProposalsService.name);

  async validateOutlineCandidate(
    projectRef: string,
    dto: CreateOutlineProposalDto,
    readSession?: AiReadSession,
  ) {
    return validateOutlineCandidate(this.deps, projectRef, dto, readSession);
  }

  createChapter(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateChapterDraftDto,
  ) {
    return createChapter(this.deps, projectRef, idempotencyKey, dto);
  }

  createOutline(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateOutlineProposalDto,
    readSession?: AiReadSession,
    // Runs after validation and before anything is written; it may reject the
    // save or return the rule codes the author chose to waive.
    beforeSave?: (
      warnings: unknown[],
    ) => Promise<{ waivedRules: Array<Record<string, unknown>> } | null>,
  ) {
    return createOutline(
      this.deps,
      projectRef,
      idempotencyKey,
      dto,
      readSession,
      beforeSave,
    );
  }

  createCanon(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateCanonProposalDto,
  ) {
    return createCanon(this.deps, projectRef, idempotencyKey, dto);
  }

  createCanonDocument(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateCanonDocumentProposalDto,
  ) {
    return createCanonDocument(this.deps, projectRef, idempotencyKey, dto);
  }

  createEntity(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateEntityProposalDto,
  ) {
    return createEntity(this.deps, projectRef, idempotencyKey, dto);
  }

  createIdea(projectRef: string, idempotencyKey: string, dto: CreateIdeaDto) {
    return createIdea(this.deps, projectRef, idempotencyKey, dto);
  }

  updateIdea(projectRef: string, idempotencyKey: string, dto: UpdateIdeaDto) {
    return updateIdea(this.deps, projectRef, idempotencyKey, dto);
  }

  createMotif(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateMotifProposalDto,
  ) {
    return createMotif(this.deps, projectRef, idempotencyKey, dto);
  }

  createProjectMotif(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateMotifProposalDto,
  ) {
    return createProjectMotif(this.deps, projectRef, idempotencyKey, dto);
  }

  async revisionTargetDocumentType(
    projectId: string,
    targetDocumentId: string,
  ): Promise<string> {
    return revisionTargetDocumentType(this.deps, projectId, targetDocumentId);
  }

  createRevision(
    projectRef: string,
    idempotencyKey: string,
    dto: CreateRevisionDto,
    readSession?: AiReadSession,
  ) {
    return createRevision(
      this.deps,
      projectRef,
      idempotencyKey,
      dto,
      readSession,
    );
  }
}
