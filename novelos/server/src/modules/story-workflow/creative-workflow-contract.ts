type RecordValue = Record<string, unknown>;
type CreativeTaskType =
  | 'OUTLINE_REFINEMENT'
  | 'REVERSE_ENGINEERING'
  | 'CONTINUITY_REPAIR'
  | 'CHAPTER_WRITING'
  | 'FREE_WRITING';

/** One bounded task contract shared by GPT, Claude, and other MCP clients. */
export function buildCreativeWorkflowContract(
  request: RecordValue,
  context: RecordValue,
) {
  const direction = record(request.authorDirection);
  const skipped = new Set(
    Array.isArray(direction?.skippedSteps) ? direction.skippedSteps : [],
  );
  const taskType = creativeTaskType(
    text(request.taskType),
    skipped.has('OUTLINE'),
  );
  const outline = record(context.activeOutline);
  const units = Array.isArray(outline?.outlineUnits)
    ? outline.outlineUnits.map(record).filter(Boolean)
    : [];
  const selected = units.find(
    (unit) => unit?.stableId === request.parentStableId,
  );
  const parent =
    selected && outline?.status === 'APPROVED' && text(outline.baseVersionId)
      ? {
          outlineId: text(outline.id),
          stableId: text(selected.stableId),
          sourceVersionId: text(outline.baseVersionId),
          status: 'APPROVED' as const,
        }
      : null;
  const workflow = record(context.aiWorkflow);
  const graph = record(context.graphReadPlan);
  const sufficiency = record(context.outlineSufficiency);
  const ownerRows = Array.isArray(graph?.primaryOwners)
    ? graph.primaryOwners
    : Array.isArray(graph?.requiredOwners)
      ? graph.requiredOwners
      : [];
  const skillRows = Array.isArray(context.skillRouting)
    ? context.skillRouting
    : [];

  return {
    version: 1,
    taskType,
    sourceMode: text(workflow?.sourceMode) || null,
    target: {
      chapterId: text(request.chapterId) || null,
      documentType: text(request.targetDocumentType) || null,
    },
    parent,
    relatedNodes: units
      .slice(0, 20)
      .map((unit) => ({
        outlineId: text(outline?.id),
        stableId: text(unit?.stableId),
        sourceVersionId: text(outline?.baseVersionId),
        title: text(unit?.title),
      }))
      .filter((unit) => unit.stableId),
    canonSources: ownerRows
      .slice(0, 12)
      .map((raw) => {
        const owner = record(raw);
        return {
          ownerId: text(owner?.ownerId),
          sourcePath: text(owner?.sourcePath),
          baseVersionId: text(owner?.baseVersionId),
        };
      })
      .filter((owner) => owner.ownerId),
    skills: skillRows
      .map((raw) => {
        const skill = record(raw);
        const sourceRef = text(skill?.sourceRef);
        return {
          skillId: text(skill?.skillId),
          version: skill?.version,
          sourceRef,
          scope: sourceRef.startsWith('@novelos/skills/')
            ? ('GLOBAL' as const)
            : ('PROJECT' as const),
        };
      })
      .filter((skill) => skill.skillId),
    desiredOutput: desiredOutput(taskType),
    unverified: Array.isArray(sufficiency?.missingResolution)
      ? sufficiency.missingResolution.filter(
          (item): item is string => typeof item === 'string',
        )
      : [],
    warnings: Array.isArray(context.warnings)
      ? context.warnings.slice(0, 20).flatMap(
          (
            item,
          ): Array<
            | string
            | {
                code: string;
                message: string;
                severity: string;
              }
          > => {
            if (typeof item === 'string') return [item];
            const warning = record(item);
            return warning && typeof warning.code === 'string'
              ? [
                  {
                    code: warning.code,
                    message: text(warning.message),
                    severity: text(warning.severity) || 'WARNING',
                  },
                ]
              : [];
          },
        )
      : [],
    nextSteps: Array.isArray(workflow?.requiredSteps)
      ? workflow.requiredSteps.filter(
          (item): item is string => typeof item === 'string',
        )
      : [],
    nextStepsAreAdvisory: true,
    authorCanSkipCreativeSteps: true,
  };
}

function creativeTaskType(
  task: string,
  freeWriting: boolean,
): CreativeTaskType {
  if (/reverse|import|reconstruct_existing/iu.test(task))
    return 'REVERSE_ENGINEERING';
  if (freeWriting || /free_writ/iu.test(task)) return 'FREE_WRITING';
  if (/continuity|repair/iu.test(task)) return 'CONTINUITY_REPAIR';
  if (/outline|chapter_map|chapter_list/iu.test(task))
    return 'OUTLINE_REFINEMENT';
  return /chapter|prose|write|revision|continue/iu.test(task)
    ? 'CHAPTER_WRITING'
    : 'FREE_WRITING';
}

const desiredOutputs = {
  OUTLINE_REFINEMENT:
    'Reviewable outline units with per-unit parent lineage and typed owner references',
  REVERSE_ENGINEERING:
    'Evidence-backed fact and event proposals, reconstructed outline, and explicit graph links',
  CONTINUITY_REPAIR: 'A proposed continuity repair with source evidence',
  CHAPTER_WRITING: 'Chapter RAW for author review',
  FREE_WRITING: 'Chapter RAW for author review',
} satisfies Record<CreativeTaskType, string>;

function desiredOutput(taskType: CreativeTaskType) {
  return Object.prototype.hasOwnProperty.call(desiredOutputs, taskType)
    ? desiredOutputs[taskType]
    : 'Chapter RAW for author review';
}

function record(value: unknown): RecordValue | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordValue)
    : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
