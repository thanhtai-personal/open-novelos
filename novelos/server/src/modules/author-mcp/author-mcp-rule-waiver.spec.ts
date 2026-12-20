import { BadRequestException } from '@nestjs/common';
import {
  authorConfirmationRequired,
  chapterRuleIssue,
  outlineRuleIssues,
} from '@server/root/modules/author-mcp/author-mcp-rule-waiver';
import { authorMcpToolErrorResult } from '@server/root/modules/author-mcp/author-mcp-tool-error';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';

describe('Author MCP rule waiver', () => {
  it('maps outline lineage and canon warnings to audit rules and ignores informational ones', () => {
    expect(
      outlineRuleIssues([
        {
          code: 'REFINEMENT_LINEAGE_MISSING',
          message: 'No parent.',
          requiredNextAction: 'Add refinesFrom.',
        },
        { code: 'MAJOR_EVENT_OWNER_NOT_VERIFIED', message: 'Unowned event.' },
        { code: 'GRAPH_COVERAGE_STALE', message: 'Graph unavailable.' },
      ]),
    ).toEqual([
      {
        ruleId: 'A19',
        code: 'REFINEMENT_LINEAGE_MISSING',
        message: 'No parent.',
        fix: 'Add refinesFrom.',
      },
      expect.objectContaining({
        ruleId: 'A24',
        code: 'MAJOR_EVENT_OWNER_NOT_VERIFIED',
      }),
    ]);
  });

  it('maps waivable chapter errors to the matching authorDirection step only', () => {
    expect(
      chapterRuleIssue(
        storyError('AI_WORLD_DELTA_REQUIRED', 'World delta is required'),
      ),
    ).toMatchObject({ ruleId: 'A10', skippedStep: 'WORLD_DELTA' });
    expect(
      chapterRuleIssue(
        storyError(
          'VALIDATION_ERROR',
          'AI prose requires Critic diagnosis evidence, not a fixed number of rewrites',
        ),
      ),
    ).toMatchObject({ ruleId: 'A12', skippedStep: 'CRITIC_REVISER' });
    expect(
      chapterRuleIssue(
        storyError('INVALID_CHAPTER_OUTLINE_LINEAGE', 'No approved map'),
      ),
    ).toMatchObject({ ruleId: 'A13', skippedStep: 'OUTLINE' });
    // Integrity failures are never waivable.
    expect(
      chapterRuleIssue(
        storyError(
          'VALIDATION_ERROR',
          'proseReview final prose version must match submitted contentMd',
        ),
      ),
    ).toBeNull();
    expect(
      chapterRuleIssue(storyError('VERSION_CONFLICT', 'Stale base')),
    ).toBeNull();
  });

  it('explains both author answers in the confirmation error', () => {
    const error = authorConfirmationRequired(
      [
        {
          ruleId: 'A10',
          code: 'AI_WORLD_DELTA_REQUIRED',
          message: 'World delta is required',
          fix: 'Derive worldDelta.',
          skippedStep: 'WORLD_DELTA',
        },
      ],
      { available: true, active: false },
    );
    const body = error.getResponse() as Record<string, unknown>;
    expect(body.code).toBe('AUTHOR_CONFIRMATION_REQUIRED');
    expect(body.message).toContain('Not saved.');
    expect(body.message).toContain(
      'A10 AI_WORLD_DELTA_REQUIRED: Derive worldDelta.',
    );
    expect(body.details).toMatchObject({
      ruleWaiver: {
        permission: 'workflow.rule_waiver',
        available: true,
        active: false,
        ifAuthorAgrees: expect.stringContaining(
          'grant_author_action_permission',
        ),
        ifAuthorDeclines: expect.stringContaining('Do not save yet'),
      },
    });
  });

  it('returns NovelOS error codes and details to MCP clients', () => {
    const result = authorMcpToolErrorResult(
      new BadRequestException({
        code: 'INVALID_OPERATION_PAYLOAD',
        message:
          'Input does not satisfy the searchStoryKnowledge operation contract: payload.query required',
        details: { issues: [{ path: 'payload.query', message: 'required' }] },
      }),
    );
    expect(result?.isError).toBe(true);
    expect(JSON.parse(result!.content[0].text)).toEqual({
      code: 'INVALID_OPERATION_PAYLOAD',
      message:
        'Input does not satisfy the searchStoryKnowledge operation contract: payload.query required',
      details: { issues: [{ path: 'payload.query', message: 'required' }] },
    });
    expect(authorMcpToolErrorResult(new Error('plain'))).toBeNull();
  });
});
