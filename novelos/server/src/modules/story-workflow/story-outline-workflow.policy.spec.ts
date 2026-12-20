import {
  currentApprovedArcOutlines,
  detectMajorNamedEvents,
  evaluateOutlineSufficiency,
  selectCurrentOutline,
  unverifiedMajorNamedEvents,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';

function outline(
  contentMd: string,
  options: {
    status?: string;
    version?: number;
    metadata?: Record<string, unknown>;
    contentJson?: Record<string, unknown>;
  } = {},
) {
  return {
    document: {
      id: `outline-${options.version ?? 1}`,
      document_type: 'ARC_OUTLINE',
      metadata_json: options.metadata ?? {},
    },
    version: {
      id: `version-${options.version ?? 1}`,
      version_number: options.version ?? 1,
      status: options.status ?? 'APPROVED',
      content_md: contentMd,
      content_json: options.contentJson ?? null,
    },
  };
}

describe('outline workflow policy', () => {
  it('detects named Vietnamese events and generic major-event constraints', () => {
    expect(detectMajorNamedEvents('Turn: Thiên Nam Đại Hội đổi luật.')).toEqual(
      ['Thiên Nam Đại Hội'],
    );
    expect(
      detectMajorNamedEvents('The historical reveal changes the route.'),
    ).toEqual(['historical reveal']);
  });

  it('does not treat planning jargon as a named story event', () => {
    expect(
      detectMajorNamedEvents(
        'This section discusses a major event and historical reveal policy.',
      ),
    ).toEqual([]);
  });

  it('strips contextual connectors before a named Đại Tế/Đại Hội', () => {
    expect(
      detectMajorNamedEvents('Thiên Nam sau Đại Tế để lại nhiều hậu quả.'),
    ).toEqual(['Đại Tế']);
    expect(detectMajorNamedEvents('Thiên Nam Đại Tế bùng nổ.')).toEqual([
      'Thiên Nam Đại Tế',
    ]);
  });

  it('requires an exact owner verification row for every detected event', () => {
    const content = 'Thiên Nam Đại Hội mở đầu; Huyền Thiên Đại Tế khép lại.';
    expect(
      unverifiedMajorNamedEvents(content, {
        majorEventVerification: { verified: true, ownerId: 'one-owner' },
      }),
    ).toEqual(['Thiên Nam Đại Hội', 'Huyền Thiên Đại Tế']);
    expect(
      unverifiedMajorNamedEvents(content, {
        majorEventVerifications: [
          { name: 'Thiên Nam Đại Hội', verified: true, ownerId: 'event-1' },
        ],
      }),
    ).toEqual(['Huyền Thiên Đại Tế']);
  });

  it('requires an AI sufficiency assessment instead of inferring readiness from keywords', () => {
    const result = evaluateOutlineSufficiency(
      outline(
        'Goal: vào đội khảo sát. Pressure: thiếu suất. Turn: đồng môn phản bội. Choice: nhận nhiệm vụ nguy hiểm. Price: mất tài nguyên. Carryover state change: mắc nợ trưởng lão.',
      ),
      'thien-nam-so-ky',
    );

    expect(result.readyForChapterMap).toBe(false);
    expect(result.missingResolution).toEqual([
      'ai_sufficiency_assessment_required',
    ]);
    expect(result.missingResolution).not.toContain('causal_turn_missing');
  });

  it('accepts an explicit AI semantic assessment before max depth', () => {
    const result = evaluateOutlineSufficiency(
      outline('Nội dung được AI đánh giá theo toàn bộ branch và canon.', {
        contentJson: {
          resolutionLevel: 5,
          outlineSufficiency: {
            readyForChapterMap: true,
            missingResolution: [],
            reasoningSummary:
              'AI judges this branch detailed enough to partition into chapters.',
          },
        },
      }),
    );

    expect(result.readyForChapterMap).toBe(true);
    expect(result.missingResolution).toEqual([]);
  });

  it('migrates legacy L7 content without an AI assessment directly to chapter mapping', () => {
    const result = evaluateOutlineSufficiency(
      outline(
        'Legacy L7 content created before AI sufficiency was persisted.',
        {
          contentJson: { resolutionLevel: 7 },
        },
      ),
    );

    expect(result.readyForChapterMap).toBe(true);
    expect(result.missingResolution).toEqual([]);
    expect(result.reasoningSummary).toContain('L7');
  });

  it('hands L7 to chapter mapping instead of demanding impossible deeper refinement', () => {
    const result = evaluateOutlineSufficiency(
      outline('L7 branch with remaining semantic packaging work.', {
        contentJson: {
          resolutionLevel: 7,
          outlineSufficiency: {
            readyForChapterMap: false,
            missingResolution: ['causal_turn_missing'],
            reasoningSummary:
              'The final causal partition can be handled while mapping chapters.',
          },
        },
      }),
    );

    expect(result.readyForChapterMap).toBe(true);
    expect(result.missingResolution).toEqual([]);
    expect(result.reasoningSummary).toContain('L7');
  });

  it('explains an explicit AI not-ready state even when it has no missingResolution entries', () => {
    const result = evaluateOutlineSufficiency(
      outline('A broad outline.', {
        contentJson: {
          outlineSufficiency: {
            readyForChapterMap: false,
            missingResolution: [],
            reasoningSummary: 'More semantic refinement is needed.',
          },
        },
      }),
    );

    expect(result.readyForChapterMap).toBe(false);
    expect(result.missingResolution).toContain('semantic_refinement_required');
  });

  it('selects the deepest semantic resolution instead of the deepest unit tree', () => {
    const current = selectCurrentOutline([
      outline('nested L2', {
        version: 99,
        contentJson: { resolutionLevel: 2, outlineDepth: 6 },
      }),
      outline('flat L6', {
        version: 1,
        contentJson: { resolutionLevel: 6, outlineDepth: 1 },
      }),
    ]);

    expect(current?.version.content_json?.resolutionLevel).toBe(6);
  });

  it('reports semantic resolution depth rather than same-document unit-tree depth', () => {
    const result = evaluateOutlineSufficiency(
      outline('A broad refinement.', {
        contentJson: {
          resolutionLevel: 6,
          outlineDepth: 1,
          outlineSufficiency: {
            readyForChapterMap: false,
            missingResolution: ['needs_more_detail'],
            reasoningSummary: 'Needs one more refinement pass.',
          },
        },
      }),
    );

    expect(result.depth).toBe(6);
  });

  it('never selects a deprecated or stale outline as current', () => {
    const current = selectCurrentOutline([
      outline('old', {
        version: 9,
        metadata: { workflowStatus: 'DEPRECATED' },
      }),
      outline('stale', { version: 8, status: 'STALE' }),
      outline('valid', { version: 3, contentJson: { outlineDepth: 2 } }),
    ]);
    expect(current?.version.version_number).toBe(3);
  });

  it('never selects BUG_BASE, routing README, or superseded source as current', () => {
    const current = selectCurrentOutline([
      outline('# BUG BASE', {
        version: 11,
        metadata: { sourcePath: 'canon/05-dan-y/BUG_BASE.md' },
      }),
      outline('# README', {
        version: 10,
        metadata: { sourcePath: 'canon/06-danh-sach-chuong/README.md' },
      }),
      outline('old', {
        version: 9,
        metadata: {
          sourceLifecycle: 'SUPERSEDED',
          sourcePath: 'canon/05-dan-y/old.md',
        },
      }),
    ]);
    expect(current).toBeNull();
  });

  it('rejects explicit DEPRECATED content even when the database version says APPROVED', () => {
    const current = selectCurrentOutline([
      outline('# Old outline\n\n**Status:** DEPRECATED', {
        version: 12,
        metadata: { sourcePath: 'canon/05-dan-y/old.md' },
      }),
    ]);
    expect(current).toBeNull();
  });

  it('blocks an ambiguous major named event until its live owner is verified', () => {
    const unverified = evaluateOutlineSufficiency(
      outline(
        'Goal: dự tuyển. Pressure: hạn ngạch. Turn: Thiên Nam Đại Hội đổi luật. Choice: tham gia. Price: lộ bài. Carryover: state change sau kỳ tuyển.',
      ),
    );
    expect(unverified.missingResolution).toContain(
      'major_named_event_owner_unverified',
    );

    const verified = evaluateOutlineSufficiency(
      outline(
        'Goal: dự tuyển. Pressure: hạn ngạch. Turn: Thiên Nam Đại Hội đổi luật. Choice: tham gia. Price: lộ bài. Carryover: state change sau kỳ tuyển.',
        {
          contentJson: {
            majorEventVerification: { verified: true, ownerId: 'event-owner' },
          },
        },
      ),
    );
    expect(verified.missingResolution).not.toContain(
      'major_named_event_owner_unverified',
    );
  });

  it('does not let an AI sufficiency result bypass named-event owner verification', () => {
    const result = evaluateOutlineSufficiency(
      outline(
        'Goal: dự tuyển. Pressure: hạn ngạch. Turn: Thiên Nam Đại Hội đổi luật. Choice: tham gia. Price: lộ bài. Carryover: state change sau kỳ tuyển.',
        {
          contentJson: {
            outlineSufficiency: {
              readyForChapterMap: true,
              missingResolution: [],
              reasoningSummary: 'ready',
            },
          },
        },
      ),
    );

    expect(result.readyForChapterMap).toBe(false);
    expect(result.missingResolution).toContain(
      'major_named_event_owner_unverified',
    );
  });

  it('keeps objective owner verification as a server-side safety guard at L7', () => {
    const result = evaluateOutlineSufficiency(
      outline(
        'Goal: dự tuyển. Pressure: hạn ngạch. Turn: Thiên Nam Đại Hội đổi luật. Choice: tham gia. Price: lộ bài. Carryover: state change sau kỳ tuyển.',
        {
          contentJson: {
            resolutionLevel: 7,
            outlineSufficiency: {
              readyForChapterMap: true,
              missingResolution: [],
              reasoningSummary: 'AI says chapter-ready.',
            },
            majorEventVerification: { verified: true },
          },
        },
      ),
    );

    expect(result.readyForChapterMap).toBe(false);
    expect(result.missingResolution).toContain(
      'major_named_event_owner_unverified',
    );
  });

  it('does not treat an ambiguous ownerRef label as exact owner verification', () => {
    const result = evaluateOutlineSufficiency(
      outline(
        'Goal: dự tuyển. Pressure: hạn ngạch. Turn: Thiên Nam Đại Hội đổi luật. Choice: tham gia. Price: lộ bài. Carryover: state change sau kỳ tuyển.',
        {
          contentJson: {
            majorEventVerification: { verified: true, ownerRef: 'Đại Hội' },
          },
        },
      ),
    );

    expect(result.readyForChapterMap).toBe(false);
    expect(result.missingResolution).toContain(
      'major_named_event_owner_unverified',
    );
  });
  it('does not select former L5 when a rebuilt L2 replaced its parent units', () => {
    const root = outline('L1', {
      version: 1,
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [
          { stableId: 'l1', type: 'phase', title: 'Quỷ Long', order: 1 },
        ],
      },
    });
    const rebuiltL2 = outline('rebuilt L2', {
      version: 2,
      contentJson: {
        resolutionLevel: 2,
        outlineUnits: [
          {
            stableId: 'l2-new',
            type: 'arc',
            title: 'Kẻ lạc giới',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-1',
                stableId: 'l1',
                resolutionLevel: 1,
                sourceVersionId: 'version-1',
              },
            ],
          },
        ],
      },
    });
    const obsoleteL3 = outline('obsolete L3', {
      version: 3,
      contentJson: {
        resolutionLevel: 3,
        outlineUnits: [
          {
            stableId: 'l3-old',
            type: 'arc',
            title: 'Cũ',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-2',
                stableId: 'l2-removed',
                resolutionLevel: 2,
                sourceVersionId: 'version-2',
              },
            ],
          },
        ],
      },
    });
    const obsoleteL4 = outline('obsolete L4', {
      version: 4,
      contentJson: {
        resolutionLevel: 4,
        outlineUnits: [
          {
            stableId: 'l4-old',
            type: 'arc',
            title: 'Cũ',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-3',
                stableId: 'l3-old',
                resolutionLevel: 3,
                sourceVersionId: 'version-3',
              },
            ],
          },
        ],
      },
    });
    const obsoleteL5 = outline('obsolete L5', {
      version: 5,
      contentJson: {
        resolutionLevel: 5,
        outlineUnits: [
          {
            stableId: 'l5-old',
            type: 'arc',
            title: 'Cũ',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-4',
                stableId: 'l4-old',
                resolutionLevel: 4,
                sourceVersionId: 'version-4',
              },
            ],
          },
        ],
      },
    });
    const scrumL3 = outline('scrum L3', {
      version: 6,
      contentJson: {
        resolutionLevel: 3,
        outlineUnits: [
          {
            stableId: 'l3-scrum',
            type: 'arc',
            title: 'Đời sống Quỷ Long',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-2',
                stableId: 'l2-new',
                resolutionLevel: 2,
                sourceVersionId: 'version-2',
              },
            ],
          },
        ],
      },
    });
    const rows = [root, rebuiltL2, obsoleteL3, obsoleteL4, obsoleteL5, scrumL3];

    expect(selectCurrentOutline(rows)?.document.id).toBe('outline-6');
    expect(
      currentApprovedArcOutlines(rows).map(({ document }) => document.id),
    ).toEqual(['outline-6', 'outline-2', 'outline-1']);
    // Historical APPROVED documents are not deleted or rewritten.
    expect(obsoleteL5.version.status).toBe('APPROVED');
  });

  it('still selects the deepest approved outline on a fully valid refinement chain', () => {
    const root = outline('root', {
      version: 1,
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [
          { stableId: 'root', type: 'phase', title: 'Root', order: 1 },
        ],
      },
    });
    const child = outline('child', {
      version: 2,
      contentJson: {
        resolutionLevel: 2,
        outlineUnits: [
          {
            stableId: 'child',
            type: 'arc',
            title: 'Child',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-1',
                stableId: 'root',
                resolutionLevel: 1,
                sourceVersionId: 'version-1',
              },
            ],
          },
        ],
      },
    });
    const grandchild = outline('grandchild', {
      version: 3,
      contentJson: {
        resolutionLevel: 3,
        outlineUnits: [
          {
            stableId: 'grandchild',
            type: 'arc',
            title: 'Grandchild',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-2',
                stableId: 'child',
                resolutionLevel: 2,
                sourceVersionId: 'version-2',
              },
            ],
          },
        ],
      },
    });
    expect(selectCurrentOutline([root, child, grandchild])?.document.id).toBe(
      'outline-3',
    );
  });

  it('resolves a cross-level parent link by node identity even when the stored version is old', () => {
    const root = outline('root', {
      version: 1,
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [
          { stableId: 'root', type: 'phase', title: 'Root', order: 1 },
        ],
      },
    });
    const stale = outline('stale child', {
      version: 2,
      contentJson: {
        resolutionLevel: 2,
        outlineUnits: [
          {
            stableId: 'child',
            type: 'arc',
            title: 'Child',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'outline-1',
                stableId: 'root',
                resolutionLevel: 1,
                sourceVersionId: 'older-version-1',
              },
            ],
          },
        ],
      },
    });
    // The stored sourceVersionId is audit-only: the link names the parent
    // node (outline-1 : root), and the server resolves it to the node's
    // current approved version. A stale recorded version cannot orphan the
    // child.
    expect(selectCurrentOutline([root, stale])?.document.id).toBe('outline-2');
  });
});
