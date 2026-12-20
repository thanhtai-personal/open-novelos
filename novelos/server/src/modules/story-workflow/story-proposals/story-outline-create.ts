import { HttpException } from '@nestjs/common';
import type { CreateOutlineProposalDto } from '@server/root/modules/story-workflow/dto/create-outline-proposal.dto';
import { createHash } from 'node:crypto';
import { prepareOutlineCandidate } from '@server/root/modules/story-workflow/story-proposals/story-outline-prepare';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import {
  auditProposal,
  runIdempotent,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-idempotency';
import type { AiReadSession } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import {
  objectRecord,
  outlineSkillValidationContext,
  outlineUnitStableIds,
  resultId,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export function createOutline(
  deps: StoryProposalDeps,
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
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createOutlineProposal',
    async (project) => {
      const prepared = await prepareOutlineCandidate(
        deps,
        project,
        dto,
        readSession,
      );
      const waiver = beforeSave ? await beforeSave(prepared.warnings) : null;
      const { knowledgeVersion, existing, documentType, sourcePath, slug } =
        prepared;
      const contentJson = waiver
        ? {
            ...prepared.contentJson,
            aiRuleWaiver: {
              permission: 'workflow.rule_waiver',
              rules: waiver.waivedRules,
            },
          }
        : prepared.contentJson;
      const provenance = await deps.resources.planOutlineNodeSkillProvenance({
        projectId: project.id,
        ownerUserId: project.owner_user_id,
        unitIds: outlineUnitStableIds(contentJson),
        declarations: dto.nodeSkillProvenance,
        readSession,
        runId: createHash('sha256')
          .update(`${project.id}:createOutlineProposal:${idempotencyKey}`)
          .digest('hex'),
        validationContext: outlineSkillValidationContext(
          documentType,
          contentJson,
        ),
      });
      const result = await deps.records.createDocumentProposal({
        projectId: project.id,
        documentType,
        slug,
        title: dto.title,
        contentMd: dto.contentMd,
        contentJson,
        baseVersionId: dto.baseVersionId ?? null,
        baseOwnerRevision: dto.baseOwnerRevision ?? null,
        knowledgeVersion,
        reviewType: 'OUTLINE_PROPOSAL',
        summary: dto.summary,
        metadata: {
          ...(existing?.document.metadata_json ?? {}),
          externalId: dto.outlineId,
          sourcePath,
        },
      });
      await deps.resources.attachValidatedUsage(
        projectRef,
        'DOCUMENT_VERSION',
        resultId(result, 'versionId'),
        dto.usedResources,
      );
      await deps.resources.addOutlineNodeSkillProvenance(
        project.id,
        resultId(result, 'versionId'),
        provenance,
      );
      await auditProposal(
        deps.projects,
        project.id,
        'outline-proposal',
        result,
      );
      return { ...result, warnings: prepared.warnings };
    },
  );
}

export async function validateOutlineCandidate(
  deps: StoryProposalDeps,
  projectRef: string,
  dto: CreateOutlineProposalDto,
  readSession?: AiReadSession,
) {
  const project = await deps.projects.resolve(projectRef);
  try {
    const prepared = await prepareOutlineCandidate(
      deps,
      project,
      dto,
      readSession,
    );
    return {
      valid: true,
      warnings: prepared.warnings,
      resolutionLevel: prepared.resolutionLevel,
      resolutionName: prepared.resolutionName,
      documentType: prepared.documentType,
      sourcePath: prepared.sourcePath,
      normalizedOutlineUnits: prepared.contentJson.outlineUnits ?? [],
    };
  } catch (error) {
    if (!(error instanceof HttpException)) throw error;
    const response = error.getResponse();
    const payload = objectRecord(response);
    return {
      valid: false,
      issues: [
        {
          code:
            typeof payload?.code === 'string'
              ? payload.code
              : 'OUTLINE_VALIDATION_FAILED',
          message:
            typeof payload?.message === 'string'
              ? payload.message
              : 'Outline candidate validation failed',
          details: objectRecord(payload?.details) ?? {},
        },
      ],
    };
  }
}
