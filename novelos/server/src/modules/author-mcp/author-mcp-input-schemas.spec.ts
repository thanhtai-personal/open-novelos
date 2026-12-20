import * as z from 'zod/v4';
import {
  FOCUSED_TOOL_INPUTS,
  focusedToolInputSchema,
} from '@server/root/modules/author-mcp/author-mcp-input-schemas';
import {
  GUIDE_TOPICS,
  prepareChecklist,
} from '@server/root/modules/author-mcp/author-mcp-guide';

const payloadKeys = (name: string) => {
  const shape = focusedToolInputSchema(name, false);
  const payload = shape.payload as
    | z.ZodOptional<z.ZodObject<Record<string, z.ZodType>>>
    | undefined;
  return payload ? Object.keys(payload.unwrap().shape) : [];
};

describe('Author MCP focused tool input schemas', () => {
  it('gives read tools only the fields their operation reads', () => {
    expect(payloadKeys('getStoryProgress')).toEqual([]);
    expect(payloadKeys('searchStoryKnowledge')).toEqual([
      'query',
      'chapterId',
      'types',
      'limit',
    ]);
    expect(payloadKeys('approveReview')).toEqual([
      'reviewId',
      'expectedBaseVersionId',
    ]);
    expect(payloadKeys('createOutlineProposal')).toEqual(
      expect.arrayContaining([
        'outlineUnits',
        'contentJson',
        'resolutionLevel',
      ]),
    );
    // Outline lineage guidance stays off unrelated tools.
    for (const name of [
      'getStoryProgress',
      'createChapterDraft',
      'searchStoryGraph',
    ]) {
      expect(payloadKeys(name)).not.toContain('outlineUnits');
    }
  });

  it('keeps extra fields from older clients for the server validators', () => {
    const schema = z.object(
      focusedToolInputSchema('searchStoryKnowledge', false),
    );
    const parsed = schema.parse({
      projectId: 'project',
      payload: { query: 'Lâm Phong', legacyField: 1 },
      query: { page: 2 },
    });
    expect(parsed.payload).toEqual({ query: 'Lâm Phong', legacyField: 1 });
  });

  it('requires an idempotency key and path params where the operation needs them', () => {
    const write = z.object(focusedToolInputSchema('createChapterDraft', true));
    expect(write.safeParse({ projectId: 'project', payload: {} }).success).toBe(
      false,
    );
    expect(
      write.safeParse({
        projectId: 'project',
        payload: {},
        idempotencyKey: 'chapter-1',
        activityId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      }).success,
    ).toBe(true);
    const read = z.object(focusedToolInputSchema('getStorySkill', false));
    expect(read.safeParse({ projectId: 'project' }).success).toBe(false);
  });

  it('defines an input schema for every focused tool it lists', () => {
    for (const name of Object.keys(FOCUSED_TOOL_INPUTS)) {
      expect(() => focusedToolInputSchema(name, false)).not.toThrow();
    }
    expect(() => focusedToolInputSchema('unknownTool', false)).toThrow();
  });
});

describe('Author MCP guide and prepare checklist', () => {
  it('serves the moved outline and chapter guidance on demand', () => {
    expect(GUIDE_TOPICS['outline-lineage'].join(' ')).toContain('refinesFrom');
    expect(GUIDE_TOPICS['outline-lineage'].join(' ')).toContain(
      'AUTHOR_CONFIRMATION_REQUIRED',
    );
    expect(GUIDE_TOPICS['chapter-write'].join(' ')).toContain('worldDelta');
    expect(GUIDE_TOPICS['rule-waiver'].join(' ')).toContain(
      'workflow.rule_waiver',
    );
  });

  it('lists required skills and save fields, minus steps the author skipped', () => {
    const checklist = prepareChecklist(
      'prepareStoryContext',
      {
        taskType: 'write_chapter',
        authorDirection: { skippedSteps: ['WORLD_DELTA'] },
      },
      {
        aiWorkflow: {
          requiredSkillChecks: [
            { skillId: 'skill-1', version: 3, sourceRef: 'x', step: 'y' },
          ],
        },
      },
      { available: true, active: false },
    );
    expect(checklist.requiredSkills).toEqual([
      { skillId: 'skill-1', version: 3 },
    ]);
    expect(checklist.saveWith.join(' ')).not.toContain('worldDelta');
    expect(checklist.saveWith.join(' ')).toContain('proseReview');
    expect(checklist.saveWith).toContain('authorDirection (same skippedSteps)');
    expect(checklist.ruleWaiver).toEqual({ available: true, active: false });

    const outline = prepareChecklist('prepareOutlineContext', {}, {}, null);
    expect(outline.saveWith.join(' ')).toContain('refinesFrom');
    expect(outline.guideTopics).toContain('outline-lineage');
  });
});
