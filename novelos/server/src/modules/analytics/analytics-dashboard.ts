type PropertyValue = string | number | boolean | null;

export type AnalyticsEventRow = {
  event_name: string;
  user_id: string | null;
  anonymous_id: string;
  session_id: string;
  project_id: string | null;
  chapter_id: string | null;
  properties: Record<string, PropertyValue>;
  occurred_at: string;
};

const MEANINGFUL_EVENTS = new Set([
  'project_created',
  'project_opened',
  'idea_created',
  'blueprint_created',
  'outline_level_created',
  'chapter_plan_created',
  'scene_plan_created',
  'scene_plan_edited',
  'chapter_opened',
  'chapter_draft_started',
  'chapter_draft_saved',
  'chapter_review_started',
  'chapter_review_completed',
  'chapter_ready_created',
  'chapter_settled',
  'chapter_rewrite_started',
  'chapter_rewrite_completed',
  'timeline_node_created',
  'timeline_node_activated',
  'timeline_active_node_advanced',
  'character_projection_created',
  'character_projection_updated',
  'ai_task_started',
  'ai_task_completed',
  'context_prepare_completed',
  'continuity_rewind_completed',
  'state_rebase_completed',
]);

const FUNNEL_STEPS = [
  ['landing', ['landing_viewed']],
  ['sign_in', ['sign_in_completed']],
  ['project', ['project_created', 'project_opened']],
  [
    'idea_outline',
    ['idea_created', 'blueprint_created', 'outline_level_created'],
  ],
  ['authoring', ['chapter_opened']],
  ['first_draft', ['chapter_draft_started', 'chapter_draft_saved']],
  ['ready_settled', ['chapter_ready_created', 'chapter_settled']],
] as const;

const AI_PROVIDERS = ['gpt', 'openai_api', 'claude_api'] as const;

export function buildAnalyticsDashboard(
  rows: AnalyticsEventRow[],
  range: { from: Date; to: Date },
) {
  const meaningfulRows = rows.filter((row) =>
    MEANINGFUL_EVENTS.has(row.event_name),
  );
  const activeUsers = unique(meaningfulRows, (row) => row.user_id);
  const activeProjects = unique(meaningfulRows, (row) => row.project_id);
  const chaptersSettled = count(rows, 'chapter_settled');

  return {
    range: { from: range.from.toISOString(), to: range.to.toISOString() },
    overview: {
      activeUsers: activeUsers.size,
      newUsers: unique(
        rows.filter((row) => row.event_name === 'sign_in_completed'),
        (row) => row.user_id,
      ).size,
      activeProjects: activeProjects.size,
      newProjects: count(rows, 'project_created'),
      chaptersSettled,
      aiTasksCompleted: count(rows, 'ai_task_completed'),
    },
    activationFunnel: FUNNEL_STEPS.map(([key, names]) => ({
      key,
      value: unique(
        rows.filter((row) =>
          (names as readonly string[]).includes(row.event_name),
        ),
        actorKey,
      ).size,
    })),
    storyWorldActivity: {
      activeStoryWorlds: activeProjects.size,
      chaptersWritten: count(rows, 'chapter_draft_saved'),
      chaptersSettled,
      timelineNodesAdvanced: count(rows, 'timeline_active_node_advanced'),
      characterProjectionsGenerated:
        count(rows, 'character_projection_created') +
        count(rows, 'character_projection_updated'),
      continuityRewrites: count(rows, 'continuity_rewind_completed'),
    },
    ai: buildAiMetrics(rows),
    featureAdoption: buildFeatureAdoption(rows, activeProjects.size),
    retention: buildRetention(rows, range.to),
    northStar: buildNorthStar(rows, range.to),
    daily: buildDaily(rows, range),
  };
}

function buildAiMetrics(rows: AnalyticsEventRow[]) {
  const providers = Object.fromEntries(
    AI_PROVIDERS.map((provider) => {
      const providerRows = rows.filter(
        (row) => row.properties.provider === provider,
      );
      const started = count(providerRows, 'ai_task_started');
      const completedRows = providerRows.filter(
        (row) => row.event_name === 'ai_task_completed',
      );
      const failed = count(providerRows, 'ai_task_failed');
      const approved = count(providerRows, 'ai_proposal_approved');
      const edited = count(providerRows, 'ai_proposal_edited');
      const rejected = count(providerRows, 'ai_proposal_rejected');
      const decided = approved + edited + rejected;
      return [
        provider,
        {
          configuredProjects: unique(
            providerRows.filter(
              (row) => row.event_name === 'ai_provider_setup_completed',
            ),
            (row) => row.project_id,
          ).size,
          tasksStarted: started,
          tasksCompleted: completedRows.length,
          tasksFailed: failed,
          completionRate: rate(completedRows.length, started),
          failureRate: rate(failed, started),
          medianLatencyMs: median(
            completedRows.map((row) => numberProperty(row, 'duration_ms')),
          ),
          inputTokens: sum(completedRows, 'input_token_count'),
          outputTokens: sum(completedRows, 'output_token_count'),
          proposalAcceptanceRate: rate(approved + edited, decided),
        },
      ];
    }),
  );
  return { providers };
}

function buildFeatureAdoption(rows: AnalyticsEventRow[], denominator: number) {
  const definitions = [
    [
      'timeline',
      (row: AnalyticsEventRow) => row.event_name.startsWith('timeline_'),
    ],
    [
      'character_projection',
      (row: AnalyticsEventRow) =>
        row.event_name.startsWith('character_projection_'),
    ],
    [
      'ai',
      (row: AnalyticsEventRow) =>
        row.event_name.startsWith('ai_task_') ||
        row.event_name.startsWith('ai_proposal_'),
    ],
    [
      'context_preparation',
      (row: AnalyticsEventRow) => row.event_name.startsWith('context_prepare_'),
    ],
    [
      'scene_planning',
      (row: AnalyticsEventRow) => row.event_name.startsWith('scene_plan_'),
    ],
    [
      'rewrite',
      (row: AnalyticsEventRow) =>
        row.event_name.includes('rewrite') ||
        row.event_name.startsWith('continuity_rewind_'),
    ],
    [
      'semantic_audit',
      (row: AnalyticsEventRow) => row.properties.task_type === 'semantic_audit',
    ],
    [
      'style_audit',
      (row: AnalyticsEventRow) => row.properties.task_type === 'style_audit',
    ],
  ] as const;

  return definitions.map(([key, matches]) => {
    const projectCount = unique(
      rows.filter(matches),
      (row) => row.project_id,
    ).size;
    return { key, projectCount, adoptionRate: rate(projectCount, denominator) };
  });
}

function buildRetention(rows: AnalyticsEventRow[], rangeEnd: Date) {
  const byUser = new Map<string, AnalyticsEventRow[]>();
  for (const row of rows) {
    if (!row.user_id || !MEANINGFUL_EVENTS.has(row.event_name)) continue;
    const userRows = byUser.get(row.user_id) ?? [];
    userRows.push(row);
    byUser.set(row.user_id, userRows);
  }

  return Object.fromEntries(
    [1, 7, 30].map((day) => {
      let eligible = 0;
      let retained = 0;
      for (const userRows of byUser.values()) {
        const times = userRows
          .map((row) => new Date(row.occurred_at).getTime())
          .sort((left, right) => left - right);
        const first = times[0];
        const start = first + day * 86_400_000;
        const end = start + 86_400_000;
        if (rangeEnd.getTime() < start) continue;
        eligible += 1;
        if (times.some((time) => time >= start && time < end)) retained += 1;
      }
      return [
        `d${day}`,
        {
          eligibleUsers: eligible,
          retainedUsers: retained,
          rate: rate(retained, eligible),
        },
      ];
    }),
  );
}

function buildNorthStar(rows: AnalyticsEventRow[], rangeEnd: Date) {
  const weekStart = rangeEnd.getTime() - 7 * 86_400_000;
  const weeklyRows = rows.filter(
    (row) => new Date(row.occurred_at).getTime() >= weekStart,
  );
  const activeProjectCount = unique(
    weeklyRows.filter((row) => MEANINGFUL_EVENTS.has(row.event_name)),
    (row) => row.project_id,
  ).size;
  const chaptersSettled = count(weeklyRows, 'chapter_settled');
  const projectCreatedAt = new Map<string, number>();
  const firstSettledAt = new Map<string, number>();
  for (const row of rows) {
    if (!row.project_id) continue;
    const time = new Date(row.occurred_at).getTime();
    if (row.event_name === 'project_created') {
      projectCreatedAt.set(
        row.project_id,
        Math.min(projectCreatedAt.get(row.project_id) ?? time, time),
      );
    }
    if (row.event_name === 'chapter_settled') {
      firstSettledAt.set(
        row.project_id,
        Math.min(firstSettledAt.get(row.project_id) ?? time, time),
      );
    }
  }
  const firstSettledHours = [...firstSettledAt]
    .map(([projectId, settledAt]) => {
      const createdAt = projectCreatedAt.get(projectId);
      return createdAt === undefined
        ? null
        : (settledAt - createdAt) / 3_600_000;
    })
    .filter((value): value is number => value !== null && value >= 0);

  return {
    weeklyActiveStoryWorlds: activeProjectCount,
    settledChaptersPerActiveStoryWorld:
      activeProjectCount === 0
        ? 0
        : round(chaptersSettled / activeProjectCount),
    medianHoursToFirstSettledChapter: median(firstSettledHours),
  };
}

function buildDaily(
  rows: AnalyticsEventRow[],
  range: { from: Date; to: Date },
) {
  const result = [];
  const cursor = new Date(range.from);
  cursor.setUTCHours(0, 0, 0, 0);
  const end = new Date(range.to);
  end.setUTCHours(0, 0, 0, 0);
  while (cursor <= end) {
    const date = cursor.toISOString().slice(0, 10);
    const dayRows = rows.filter((row) => row.occurred_at.slice(0, 10) === date);
    result.push({
      date,
      activeStoryWorlds: unique(
        dayRows.filter((row) => MEANINGFUL_EVENTS.has(row.event_name)),
        (row) => row.project_id,
      ).size,
      chaptersSettled: count(dayRows, 'chapter_settled'),
      aiTasksCompleted: count(dayRows, 'ai_task_completed'),
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

function actorKey(row: AnalyticsEventRow): string | null {
  return row.user_id ?? row.anonymous_id ?? row.session_id;
}

function unique(
  rows: AnalyticsEventRow[],
  select: (row: AnalyticsEventRow) => string | null,
) {
  return new Set(
    rows.map(select).filter((value): value is string => Boolean(value)),
  );
}

function count(rows: AnalyticsEventRow[], eventName: string) {
  return rows.filter((row) => row.event_name === eventName).length;
}

function sum(rows: AnalyticsEventRow[], property: string) {
  return rows.reduce((total, row) => total + numberProperty(row, property), 0);
}

function numberProperty(row: AnalyticsEventRow, property: string) {
  const value = row.properties[property];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? round(sorted[middle])
    : round((sorted[middle - 1] + sorted[middle]) / 2);
}

function rate(numerator: number, denominator: number) {
  return denominator === 0 ? 0 : round((numerator / denominator) * 100);
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}
