# ADR-008: Mandatory AI story workflow with delegated continuation

## Status

Superseded in part

Outline level progression is superseded by the
[current creative workflow](../system/10_CREATIVE_WORKFLOW.md): AI now requires
an APPROVED current parent before creating the next semantic level. Direct author
work remains ungated.

## Date

2026-09-15

## Context

NovelOS intentionally lets an author write directly without first completing an
outline, chapter list, or review checkpoint. Applying the same freedom to an AI
worker, however, lets generated prose skip live context, craft skills, continuity,
and persistence rules. Older projects also commonly contain useful manuscript
prose without all of the structured layers expected by the current workflow.

Stopping at every AI-generated intermediate artifact creates the opposite problem:
an author who asked for a finished result must repeatedly approve mechanical
reconstruction and planning steps before the AI can continue.

## Decision

1. Direct author editing remains ungated. Substantial AI story work must call
   `prepareStoryContext` and execute its ordered `aiWorkflow.requiredSteps`.
2. NovelOS classifies live project state as `NEW_FROM_IDEA`,
   `EXISTING_FREEFORM`, or `STRUCTURED_EXISTING` and reports missing foundation,
   character/world, outline, and chapter-list layers.
3. For `EXISTING_FREEFORM`, AI reconstructs missing layers from the manuscript
   before writing. Reconstruction preserves provenance and labels explicit facts,
   strong inferences, and new proposals separately.
4. An explicit author request for AI work grants
   `AUTHOR_DELEGATED_CONTINUE` within that request's project and scope. The AI may
   select intermediate routes and use artifacts created in the same run without
   pausing for author review at each layer.
5. Delegated continuation does not make provisional artifacts canon. NovelOS keeps
   review/audit/rollback state and remains the only persistence and promotion
   boundary, including project, freshness, base-version, and idempotency checks.

## Alternatives considered

### Let AI inherit the author's freeform permission

Rejected because it makes live-context retrieval, planning, craft, and continuity
optional precisely where automated generation needs deterministic constraints.

### Require author approval after every generated layer

Rejected because it turns review into a mechanical permission gate and prevents the
AI from completing the result the author already requested.

### Auto-promote every intermediate result to canon

Rejected because inference would become indistinguishable from observed manuscript
facts and an AI worker could overwrite a newer owner state.

## Consequences

- Custom GPTs and local AI runtimes can continue from idea through provisional
  structure to the requested artifact without intermediate approval pauses.
- Existing freeform stories gain missing structure incrementally without rewriting
  their manuscript as normalized data.
- Authors retain direct editing freedom and can inspect, revise, or roll back every
  AI-created artifact.
- Callers must treat `aiWorkflow.requiredSteps` as executable policy rather than
  informational metadata.
