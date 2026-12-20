export type AnalyticsRangePreset = 7 | 30 | 90 | 'custom';

export type AnalyticsDashboard = {
  range: { from: string; to: string };
  overview: {
    activeUsers: number;
    newUsers: number;
    activeProjects: number;
    newProjects: number;
    chaptersSettled: number;
    aiTasksCompleted: number;
  };
  activationFunnel: Array<{ key: string; value: number }>;
  storyWorldActivity: {
    activeStoryWorlds: number;
    chaptersWritten: number;
    chaptersSettled: number;
    timelineNodesAdvanced: number;
    characterProjectionsGenerated: number;
    continuityRewrites: number;
  };
  ai: {
    providers: Record<
      'gpt' | 'openai_api' | 'claude_api',
      {
        configuredProjects: number;
        tasksStarted: number;
        tasksCompleted: number;
        tasksFailed: number;
        completionRate: number;
        failureRate: number;
        medianLatencyMs: number | null;
        inputTokens: number;
        outputTokens: number;
        proposalAcceptanceRate: number;
      }
    >;
  };
  featureAdoption: Array<{
    key: string;
    projectCount: number;
    adoptionRate: number;
  }>;
  retention: Record<
    'd1' | 'd7' | 'd30',
    { eligibleUsers: number; retainedUsers: number; rate: number }
  >;
  northStar: {
    weeklyActiveStoryWorlds: number;
    settledChaptersPerActiveStoryWorld: number;
    medianHoursToFirstSettledChapter: number | null;
  };
  daily: Array<{
    date: string;
    activeStoryWorlds: number;
    chaptersSettled: number;
    aiTasksCompleted: number;
  }>;
};
