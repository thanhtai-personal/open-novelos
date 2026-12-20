import { storyError } from '@server/root/modules/story-workflow/story-error.util';

export const AUTHOR_SKIPPABLE_CREATIVE_STEPS = [
  'SKILLS',
  'CANON_CONTEXT',
  'OUTLINE',
  'SCENE_PLAN',
  'WORLD_STATE',
  'CRITIC_REVISER',
  'WRITING_EVAL',
  'WORLD_DELTA',
] as const;

export type AuthorSkippableCreativeStep =
  (typeof AUTHOR_SKIPPABLE_CREATIVE_STEPS)[number];
export type AuthorCreativeDirection = {
  mode: 'AUTHOR_DIRECTED';
  authorInstruction: string;
  skippedSteps: AuthorSkippableCreativeStep[];
};

export function parseAuthorCreativeDirection(
  value: unknown,
): AuthorCreativeDirection | null {
  if (value === undefined || value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw storyError('VALIDATION_ERROR', 'authorDirection must be an object');
  }
  const row = value as Record<string, unknown>;
  const instruction =
    typeof row.authorInstruction === 'string'
      ? row.authorInstruction.trim()
      : '';
  const steps = row.skippedSteps;
  if (
    row.mode !== 'AUTHOR_DIRECTED' ||
    !instruction ||
    instruction.length > 1000 ||
    !Array.isArray(steps) ||
    !steps.length ||
    steps.length > AUTHOR_SKIPPABLE_CREATIVE_STEPS.length ||
    steps.some(
      (step) =>
        !AUTHOR_SKIPPABLE_CREATIVE_STEPS.includes(
          step as AuthorSkippableCreativeStep,
        ),
    ) ||
    new Set(steps).size !== steps.length
  ) {
    throw storyError(
      'VALIDATION_ERROR',
      'authorDirection requires an explicit instruction and distinct creative steps to skip',
    );
  }
  return {
    mode: 'AUTHOR_DIRECTED',
    authorInstruction: instruction,
    skippedSteps: steps as AuthorSkippableCreativeStep[],
  };
}

export function creativeWorkflowStatus(
  direction: AuthorCreativeDirection | null,
) {
  const skippedSteps = direction?.skippedSteps ?? [];
  return {
    mode: direction?.mode ?? 'STANDARD',
    skippedSteps,
    ...(direction
      ? {
          authorInstruction: direction.authorInstruction,
          authorInstructionSource: 'MODEL_REPORTED',
        }
      : {}),
    continuityStatus:
      skippedSteps.includes('WORLD_DELTA') ||
      skippedSteps.includes('WORLD_STATE')
        ? 'UNVERIFIED'
        : 'DELTA_SUBMITTED',
    qualityStatus: skippedSteps.includes('CRITIC_REVISER')
      ? 'UNREVIEWED'
      : 'SELF_REPORTED_REVIEW',
  };
}
