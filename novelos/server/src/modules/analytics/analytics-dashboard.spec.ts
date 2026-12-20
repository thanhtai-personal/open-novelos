import {
  buildAnalyticsDashboard,
  type AnalyticsEventRow,
} from '@server/root/modules/analytics/analytics-dashboard';

function event(
  eventName: string,
  occurredAt: string,
  values: Partial<AnalyticsEventRow> = {},
): AnalyticsEventRow {
  return {
    event_name: eventName,
    user_id: 'user-1',
    anonymous_id: 'anon-1',
    session_id: 'session-1',
    project_id: 'project-1',
    chapter_id: null,
    properties: {},
    occurred_at: occurredAt,
    ...values,
  };
}

describe('buildAnalyticsDashboard', () => {
  it('builds overview, funnel, story-world, AI, adoption, and daily metrics', () => {
    const rows = [
      event('landing_viewed', '2026-09-10T08:00:00.000Z', {
        user_id: null,
      }),
      event('sign_in_completed', '2026-09-10T08:05:00.000Z'),
      event('project_created', '2026-09-10T08:10:00.000Z'),
      event('idea_created', '2026-09-10T08:20:00.000Z'),
      event('chapter_opened', '2026-09-10T08:30:00.000Z', {
        chapter_id: 'chapter-1',
      }),
      event('chapter_draft_saved', '2026-09-10T09:00:00.000Z', {
        chapter_id: 'chapter-1',
      }),
      event('chapter_settled', '2026-09-10T10:00:00.000Z', {
        chapter_id: 'chapter-1',
      }),
      event('timeline_opened', '2026-09-11T08:00:00.000Z'),
      event('ai_provider_setup_completed', '2026-09-11T08:05:00.000Z', {
        properties: { provider: 'openai_api', scope: 'project' },
      }),
      event('ai_task_started', '2026-09-11T08:10:00.000Z', {
        properties: { provider: 'openai_api', task_type: 'write' },
      }),
      event('ai_task_completed', '2026-09-11T08:10:02.000Z', {
        properties: {
          provider: 'openai_api',
          task_type: 'write',
          duration_ms: 2000,
          input_token_count: 100,
          output_token_count: 250,
        },
      }),
      event('ai_proposal_approved', '2026-09-11T08:15:00.000Z', {
        properties: { provider: 'openai_api', task_type: 'write' },
      }),
    ];

    const dashboard = buildAnalyticsDashboard(rows, {
      from: new Date('2026-09-10T00:00:00.000Z'),
      to: new Date('2026-09-16T23:59:59.999Z'),
    });

    expect(dashboard.overview).toEqual({
      activeUsers: 1,
      newUsers: 1,
      activeProjects: 1,
      newProjects: 1,
      chaptersSettled: 1,
      aiTasksCompleted: 1,
    });
    expect(dashboard.activationFunnel.map((step) => step.value)).toEqual([
      1, 1, 1, 1, 1, 1, 1,
    ]);
    expect(dashboard.storyWorldActivity).toMatchObject({
      activeStoryWorlds: 1,
      chaptersWritten: 1,
      chaptersSettled: 1,
    });
    expect(dashboard.ai.providers.openai_api).toMatchObject({
      configuredProjects: 1,
      tasksStarted: 1,
      tasksCompleted: 1,
      tasksFailed: 0,
      medianLatencyMs: 2000,
      inputTokens: 100,
      outputTokens: 250,
      proposalAcceptanceRate: 100,
    });
    expect(
      dashboard.featureAdoption.find((row) => row.key === 'timeline'),
    ).toMatchObject({
      projectCount: 1,
      adoptionRate: 100,
    });
    expect(dashboard.daily).toHaveLength(7);
  });

  it('limits weekly north-star activity to the trailing seven days', () => {
    const dashboard = buildAnalyticsDashboard(
      [
        event('chapter_settled', '2026-08-01T10:00:00.000Z', {
          project_id: 'old-project',
        }),
        event('chapter_settled', '2026-09-12T10:00:00.000Z', {
          project_id: 'current-project',
        }),
      ],
      {
        from: new Date('2026-08-01T00:00:00.000Z'),
        to: new Date('2026-09-14T23:59:59.999Z'),
      },
    );

    expect(dashboard.northStar.weeklyActiveStoryWorlds).toBe(1);
    expect(dashboard.northStar.settledChaptersPerActiveStoryWorld).toBe(1);
  });
});
