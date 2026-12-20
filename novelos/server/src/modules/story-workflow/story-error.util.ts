import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';

type StoryErrorCode =
  | 'STALE_PROPOSAL'
  | 'VERSION_CONFLICT'
  | 'INVALID_STATUS_TRANSITION'
  | 'KNOWLEDGE_VERSION_MISMATCH'
  | 'AI_WORLD_STATE_NOT_SETTLED'
  | 'AI_WORLD_DELTA_REQUIRED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'REVERSE_EVIDENCE_INVALID'
  | 'OUTLINE_LEVEL_SEMANTIC_MISMATCH'
  | 'OUTLINE_PLANNED_DEPTH_INVALID'
  | 'OUTLINE_RESOLUTION_OVERFLOW'
  | 'OUTLINE_RESOLUTION_UNDERSPECIFIED'
  | 'OUTLINE_DOCUMENT_ROLE_MISMATCH'
  | 'OUTLINE_LEVEL_REQUIRES_NEW_NODE'
  | 'OUTLINE_NODE_CHAPTER_SPAN_INSUFFICIENT'
  | 'OUTLINE_NOT_READY_FOR_CHAPTER_MAP'
  | 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED'
  | 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH'
  | 'CHAPTER_GRAPH_RECOVERY_UNAVAILABLE'
  | 'CHAPTER_GRAPH_RECOVERY_FAILED'
  | 'CHAPTER_GRAPH_CURRENT_MAP_AMBIGUOUS'
  | 'MAJOR_EVENT_OWNER_NOT_VERIFIED'
  | 'CANON_COVERAGE_INCOMPLETE'
  | 'CANON_COVERAGE_STALE'
  | 'CANON_ROUTING_SOURCE_NOT_FOUND'
  | 'GRAPH_COVERAGE_INCOMPLETE'
  | 'GRAPH_COVERAGE_STALE'
  | 'OUTLINE_GRAPH_REFERENCE_INVALID'
  | 'OUTLINE_GRAPH_LINK_REQUIRED'
  | 'OUTLINE_GRAPH_LINK_STALE'
  | 'MOTIF_REUSE_REQUIRED'
  | 'CANON_DOCUMENT_TARGET_CONFLICT'
  | 'INVALID_REFINEMENT_LEVEL'
  | 'INVALID_CHAPTER_OUTLINE_LINEAGE'
  | 'REFINEMENT_PARENT_NOT_FOUND'
  | 'REFINEMENT_PARENT_NOT_APPROVED'
  | 'REFINEMENT_REFERENCES_INCOMPLETE'
  | 'RATE_LIMITED'
  | 'PROJECT_SKILL_WRITE_DENIED'
  | 'PROTECTED_INTERNALS_REQUEST_BLOCKED'
  | 'PROJECT_SCOPE_DENIED'
  | 'SKILL_NOT_FOUND'
  | 'STORY_SKILL_READ_REQUIRED'
  | 'AUTHOR_APPROVAL_REQUIRED'
  | 'SKILL_SCOPE_DENIED'
  | 'SKILL_WRITE_DENIED'
  | 'SKILL_NAME_CONFLICT'
  | 'INVALID_SKILL_BUNDLE'
  | 'SKILL_VERSION_CONFLICT';

export function storyError(
  code: StoryErrorCode,
  message: string,
  details: Record<string, unknown> = {},
): HttpException {
  const payload = { code, message, details };
  if (
    code === 'STALE_PROPOSAL' ||
    code === 'CANON_COVERAGE_STALE' ||
    code === 'GRAPH_COVERAGE_STALE' ||
    code === 'OUTLINE_GRAPH_LINK_STALE' ||
    code === 'VERSION_CONFLICT' ||
    code === 'KNOWLEDGE_VERSION_MISMATCH' ||
    code === 'AI_WORLD_STATE_NOT_SETTLED' ||
    code === 'INVALID_REFINEMENT_LEVEL' ||
    code === 'SKILL_NAME_CONFLICT' ||
    code === 'SKILL_VERSION_CONFLICT' ||
    code === 'CANON_DOCUMENT_TARGET_CONFLICT'
  ) {
    return new ConflictException(payload);
  }
  if (
    code === 'NOT_FOUND' ||
    code === 'SKILL_NOT_FOUND' ||
    code === 'REFINEMENT_PARENT_NOT_FOUND' ||
    code === 'CANON_ROUTING_SOURCE_NOT_FOUND'
  )
    return new NotFoundException(payload);
  if (
    code === 'PROJECT_SKILL_WRITE_DENIED' ||
    code === 'PROTECTED_INTERNALS_REQUEST_BLOCKED' ||
    code === 'PROJECT_SCOPE_DENIED' ||
    code === 'SKILL_SCOPE_DENIED' ||
    code === 'SKILL_WRITE_DENIED' ||
    code === 'AUTHOR_APPROVAL_REQUIRED'
  )
    return new ForbiddenException(payload);
  if (code === 'RATE_LIMITED') {
    return new HttpException(payload, HttpStatus.TOO_MANY_REQUESTS);
  }
  return new BadRequestException(payload);
}

export function mapStoryDatabaseError(error: {
  message?: string | null;
  code?: string | null;
}): HttpException {
  const message = error.message ?? 'Story operation failed';
  if (message.includes('MOTIF_REUSE_REQUIRED')) {
    return storyError(
      'MOTIF_REUSE_REQUIRED',
      'A current project motif already matches this resource.',
      {
        existingMotifId:
          message.split('MOTIF_REUSE_REQUIRED:')[1]?.trim() || null,
        requiredNextAction:
          'read and reuse the existing motif instead of creating a duplicate',
      },
    );
  }
  if (message.includes('OUTLINE_GRAPH_LINK_REQUIRED')) {
    return storyError(
      'OUTLINE_GRAPH_LINK_REQUIRED',
      'Every AI outline node needs at least one current structured Story Graph link.',
      {
        requiredNextAction:
          'resolve the node references to current story owners and create a refreshed proposal',
      },
    );
  }
  if (message.includes('OUTLINE_GRAPH_LINK_STALE')) {
    return storyError(
      'OUTLINE_GRAPH_LINK_STALE',
      'An outline link points to a deleted, obsolete, or changed story owner.',
      {
        requiredNextAction:
          'refresh the linked owner or remap it through its stable owner path, then create a refreshed proposal',
      },
    );
  }
  if (message.includes('CANON_COVERAGE_INCOMPLETE')) {
    return storyError(
      'CANON_COVERAGE_INCOMPLETE',
      'The outline review is missing its canon coverage evidence.',
      {
        requiredNextAction:
          'reload routed and required owners, then create a refreshed proposal for author review',
      },
    );
  }
  if (message.includes('GRAPH_COVERAGE_INCOMPLETE')) {
    return storyError(
      'GRAPH_COVERAGE_INCOMPLETE',
      'The outline review is missing required Story Graph owner evidence.',
      {
        requiredNextAction:
          'prepare the exact graph-anchored outline context and rebuild the proposal evidence',
      },
    );
  }
  if (message.includes('GRAPH_COVERAGE_STALE')) {
    return storyError(
      'GRAPH_COVERAGE_STALE',
      'The active Story Graph changed after this outline proposal was created.',
      {
        requiredNextAction:
          'refresh graph context, reread changed required owners, and create a refreshed proposal',
      },
    );
  }
  if (message.includes('CANON_COVERAGE_STALE')) {
    return storyError(
      'CANON_COVERAGE_STALE',
      'A canon routing source or required owner changed after this outline proposal was created.',
      {
        requiredNextAction:
          'reload current owners, rebase or recreate the proposal, then review it again',
      },
    );
  }
  if (message.includes('CANON_ROUTING_SOURCE_NOT_FOUND')) {
    return storyError(
      'CANON_ROUTING_SOURCE_NOT_FOUND',
      'The project has no active canon routing source for this outline review.',
      {
        requiredNextAction:
          'resolve canon routing before creating a new outline proposal',
      },
    );
  }
  if (message.includes('PROJECT_NOT_FOUND')) {
    return storyError('NOT_FOUND', 'Story project was not found');
  }
  if (message.includes('STALE_PROPOSAL')) {
    return storyError('STALE_PROPOSAL', 'Proposal base version is stale');
  }
  if (message.includes('VERSION_CONFLICT')) {
    return storyError(
      'VERSION_CONFLICT',
      'Expected base version does not match',
    );
  }
  if (message.includes('INVALID_STATUS_TRANSITION')) {
    return storyError(
      'INVALID_STATUS_TRANSITION',
      'Review status transition is invalid',
    );
  }
  if (message.includes('OUTLINE_LEVEL_REQUIRES_NEW_NODE')) {
    return storyError(
      'OUTLINE_LEVEL_REQUIRES_NEW_NODE',
      'Changing outline level requires a distinct outline node',
      { authorDirectWritingBlocked: false },
    );
  }
  if (message.includes('OUTLINE_UNITS_INVALID')) {
    return storyError(
      'VALIDATION_ERROR',
      'AI outline units have an invalid internal hierarchy',
      {
        requiredNextAction:
          'Correct stableId, sibling order, and parentId within this outline document; remove any parent cycle, then request approval again.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('OUTLINE_DOCUMENT_ROLE_MISMATCH')) {
    return storyError(
      'OUTLINE_DOCUMENT_ROLE_MISMATCH',
      'ARC_OUTLINE cannot contain chapter-shaped nodes',
      {
        requiredNextAction:
          'keep broad arc nodes in ARC_OUTLINE and move chapter nodes to CHAPTER_OUTLINE before requesting AI approval again',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED')) {
    return storyError(
      'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED',
      'AI chapter map requires a current approved arc outline source',
      {
        requiredNextAction:
          'refresh the CURRENT approved ARC_OUTLINE and recreate the chapter map with its exact sourceOutlineVersionId',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH')) {
    return storyError(
      'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH',
      'AI chapter map refinements do not reach the selected current arc source',
      {
        requiredNextAction:
          'Rebuild refinesFrom for every chapter-map unit from the selected CURRENT arc or its approved descendants.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('CHAPTER_GRAPH_RECOVERY_OWNER_REQUIRED')) {
    return storyError(
      'CHAPTER_GRAPH_RECOVERY_UNAVAILABLE',
      'The approved chapter map is valid, but its Cloud project has no authorized owner for automatic Story Graph recovery.',
      {
        requiredNextAction:
          'Assign the existing project owner using the authorized ownership workflow, then retry prepareStoryContext; do not recreate the chapter outline.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (
    message.includes('CHAPTER_GRAPH_CURRENT_OUTLINE_NODE_MISSING') ||
    message.includes('CHAPTER_GRAPH_REBUILD_FAILED')
  ) {
    return storyError(
      'CHAPTER_GRAPH_RECOVERY_FAILED',
      'Automatic graph rebuild did not restore the exact approved chapter-map node and version.',
      {
        requiredNextAction:
          'Inspect the active graph projection and the current approved chapter-map version; retry the graph rebuild. Do not regenerate canon or chapter outlines.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('CHAPTER_GRAPH_CURRENT_MAP_AMBIGUOUS')) {
    return storyError(
      'CHAPTER_GRAPH_CURRENT_MAP_AMBIGUOUS',
      'More than one current approved chapter map claims the same chapter.',
      {
        requiredNextAction:
          'Resolve conflicting current map ownership before retrying the graph projection; do not select a map by title or revision.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('CHAPTER_GRAPH_DRAFT_AMBIGUOUS')) {
    return storyError(
      'VALIDATION_ERROR',
      'AI cannot choose between multiple synced Draft chapter lists.',
      {
        requiredNextAction:
          'Have the author resolve duplicate current Draft chapter-list owners, then retry graph reconciliation.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('CHAPTER_GRAPH_DRAFT_REQUIRED')) {
    return storyError(
      'VALIDATION_ERROR',
      'AI cannot continue an author Working chapter without the synced Draft chapter list.',
      {
        requiredNextAction:
          'To continue the author Working manuscript, have the author sync the Draft chapter list from NovelOS Studio, then retry; NovelOS will restore and verify its graph nodes. To revise Approved prose instead, read getStoryDocument with chapterBranch APPROVED and pass the same chapterBranch to createRevision. Neither path requires GitHub.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('AUTHOR_WORKING_CONTENT_NOT_PRESERVED')) {
    return storyError(
      'VALIDATION_ERROR',
      'AI continuation must preserve the author Working prose.',
      {
        requiredNextAction:
          'Read the full author Working chapter and append new prose without removing existing content.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID')) {
    return storyError(
      'VALIDATION_ERROR',
      'The final chapter Raw lacks valid AI prose review evidence.',
      {
        requiredNextAction:
          'Read the pending review’s final Raw, rerun the Critic → Reviser cycles on that prose, then call createRevision with proseReview and worldDelta on the matching chapter branch. Approve the new review only after its Raw is current.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('AI_CHAPTER_FINAL_WORLD_DELTA_INVALID')) {
    return storyError(
      'AI_WORLD_DELTA_REQUIRED',
      'The final chapter Raw lacks a valid world delta.',
      {
        requiredNextAction:
          'Derive worldDelta from the pending review’s final prose, then call createRevision with worldDelta and proseReview on the matching chapter branch before requesting delegated approval again.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('AI_CHAPTER_FINAL_PROSE_INVALID')) {
    return storyError(
      'VALIDATION_ERROR',
      'The final chapter Raw has no prose to approve.',
      {
        requiredNextAction:
          'Save non-empty chapter prose to Raw before requesting delegated approval.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('REFINEMENT_PARENT_NOT_APPROVED')) {
    return storyError(
      'REFINEMENT_PARENT_NOT_APPROVED',
      'AI outline refinement requires the current approved parent from the previous level',
      { authorDirectWritingBlocked: false },
    );
  }
  if (message.includes('REFINEMENT_REFERENCES_INCOMPLETE')) {
    return storyError(
      'REFINEMENT_REFERENCES_INCOMPLETE',
      'AI outline refinement contains an unmatched or stale parent reference',
      {
        requiredNextAction:
          'Refresh the current approved parent and rebuild every refinesFrom reference with its exact outlineId, stableId, sourceVersionId, and required parent resolutionLevel. For max-depth chapter packaging, L7 may reference the exact L7 ARC source instead of inventing L8.',
        authorDirectWritingBlocked: false,
      },
    );
  }
  if (message.includes('SKILL_VERSION_CONFLICT')) {
    return storyError(
      'SKILL_VERSION_CONFLICT',
      'Expected project skill version does not match',
    );
  }
  if (message.includes('SKILL_NAME_CONFLICT')) {
    return storyError(
      'SKILL_NAME_CONFLICT',
      'Project skill name already exists or cannot be changed',
    );
  }
  if (message.includes('SKILL_SCOPE_DENIED')) {
    return storyError(
      'SKILL_SCOPE_DENIED',
      'Project skill scope is not allowed',
    );
  }
  if (message.includes('SKILL_WRITE_DENIED')) {
    return storyError(
      'SKILL_WRITE_DENIED',
      'Author automation cannot mutate project skills',
    );
  }
  if (message.includes('SKILL_NOT_FOUND')) {
    return storyError('SKILL_NOT_FOUND', 'Project skill was not found');
  }
  if (message.includes('NOT_FOUND') || error.code === 'PGRST116') {
    return storyError('NOT_FOUND', 'Story resource was not found');
  }
  return storyError('VALIDATION_ERROR', message);
}
