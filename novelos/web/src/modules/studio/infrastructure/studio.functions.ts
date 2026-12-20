import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const IDEA_STATUSES = ["NEW", "CANDIDATE", "ADOPTED", "PARKED", "REJECTED", "DELETED"] as const;
const IDEA_TYPES = ["ARC", "SCENE", "FORESHADOW", "MYSTERY", "CHARACTER", "WORLDBUILDING", "PAYOFF", "CRAFT", "OTHER"] as const;
const IDEA_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
const IDEA_ROLES = ["PROJECT", "SOURCE_PATTERN"] as const;
const IDEA_CREATIVE_SCOPES = ["GENERAL", "WORLD_INITIAL", "MOTIF", "SCENE"] as const;

const projectSchema = z.object({ projectId: z.string().min(1) });
const auditRangeSchema = z.object({ projectId: z.string().min(1), from: z.number().int().min(1).optional(), to: z.number().int().min(1).optional(), ai: z.boolean().optional() });
const styleAuditSchema = z.object({ projectId: z.string().min(1), from: z.number().int().min(1).optional(), to: z.number().int().min(1).optional(), source: z.enum(["drafts","ready","raw"]).optional() });
const narrativeRebaseSchema = z.object({ projectId: z.string().min(1), reason: z.string().min(1).max(1000) });
const syncSchema = z.object({ projectId: z.string().min(1), force: z.boolean().optional() });
const aiCredentialSchema = z.object({
  provider: z.enum(["ollama", "openai", "anthropic"]).optional(),
  apiKey: z.string().max(2000).optional(),
});
const characterSyncSchema = z.object({ projectId: z.string().min(1), name: z.string().min(1).max(300) }).merge(aiCredentialSchema);
const writeSchema = z.object({ projectId: z.string().min(1), instruction: z.string().max(8000).optional() }).merge(aiCredentialSchema);
const chapterActionSchema = z.object({ projectId: z.string().min(1), chapter: z.number().int().min(1).max(9999) });
const chapterAiActionSchema = chapterActionSchema.merge(aiCredentialSchema);
const timelineSyncSchema = projectSchema.merge(aiCredentialSchema);
const projectionCorrectionSchema = projectSchema.extend({
  chapter: z.number().int().min(1).max(9999),
  characterId: z.string().min(1).max(160),
  expectedRevision: z.number().int().min(0),
  patch: z.object({
    cultivation: z.string().max(500).nullable().optional(),
    location: z.string().max(500).nullable().optional(),
    condition: z.string().max(500).nullable().optional(),
    currentActivity: z.string().max(500).nullable().optional(),
    goal: z.string().max(500).nullable().optional(),
    stateSummary: z.string().max(2000).nullable().optional(),
  }).strict().refine((patch) => Object.keys(patch).length > 0),
  note: z.string().max(2000),
});
const chapterPlanSchema = chapterAiActionSchema.extend({ instruction: z.string().max(8000).optional() });
const readSchema = z.object({ projectId: z.string().min(1), path: z.string().min(1) });
const codexJobSchema = z.object({ projectId: z.string().min(1), title: z.string().max(300).optional(), prompt: z.string().min(1).max(20000) });
const codexRunSchema = z.object({ projectId: z.string().min(1), jobId: z.string().min(1).max(200) });
const ideaListSchema = z.object({
  projectId: z.string().min(1),
  status: z.enum(IDEA_STATUSES).optional(),
  type: z.enum(IDEA_TYPES).optional(),
  role: z.enum(IDEA_ROLES).optional(),
  creativeScope: z.enum(IDEA_CREATIVE_SCOPES).optional(),
  includeArchive: z.boolean().optional(),
});
const ideaMutationSchema = z.object({
  projectId: z.string().min(1),
  id: z.string().max(80).optional(),
  title: z.string().max(300).optional(),
  status: z.enum(IDEA_STATUSES).optional(),
  type: z.enum(IDEA_TYPES).optional(),
  role: z.enum(IDEA_ROLES).optional(),
  creativeScope: z.enum(IDEA_CREATIVE_SCOPES).optional(),
  scope: z.string().max(300).optional(),
  priority: z.enum(IDEA_PRIORITIES).optional(),
  origin: z.string().max(500).optional(),
  tags: z.string().max(1000).optional(),
  ownerLinks: z.string().max(2000).optional(),
  patternId: z.string().max(120).optional(),
  motifFamilies: z.string().max(1000).optional(),
  storyFunctions: z.string().max(1000).optional(),
  pressureAxes: z.string().max(1000).optional(),
  retrievalKeys: z.string().max(2000).optional(),
  sourceWorks: z.string().max(1000).optional(),
  useWhen: z.string().max(2000).optional(),
  avoidWhen: z.string().max(2000).optional(),
  summary: z.string().max(10000).optional(),
  storyValue: z.string().max(10000).optional(),
  constraints: z.string().max(10000).optional(),
  notes: z.string().max(12000).optional(),
  hard: z.boolean().optional(),
});
const workspaceIdeaProjectSchema = z.object({
  idea: z.record(z.string(), z.unknown()),
});


const settingsSchema = z.object({
  projectId: z.string().min(1),
  settings: z.object({
    ollama: z.object({
      baseUrl: z.string().min(1).max(500),
      model: z.string().min(1).max(200),
      temperature: z.number().min(0).max(2),
      numCtx: z.number().int().min(2048).max(262144),
      timeoutMs: z.number().int().min(10000).max(3600000),
      autoCritique: z.boolean(),
      maxRevisionPasses: z.number().int().min(0).max(5),
    }),
    writing: z.object({
      requireScenePlan: z.boolean(),
      requireWritingEval: z.boolean(),
      blockOnCriticalFail: z.boolean(),
      criticalDimensions: z.array(z.string().min(1).max(100)).max(20),
    }),
    writingProfile: z.object({
      language: z.string().min(1).max(20),
      primaryGenre: z.string().min(1).max(80),
      secondaryGenres: z.array(z.string().min(1).max(80)).max(6),
      styleProfile: z.array(z.string().min(1).max(80)).max(8),
      register: z.string().min(1).max(80),
      classicalLevel: z.number().int().min(0).max(5),
      hanVietLevel: z.string().min(1).max(40),
      englishUsage: z.string().min(1).max(40),
      dialogue: z.string().min(1).max(40),
      description: z.string().min(1).max(40),
      proseDensity: z.string().min(1).max(40),
      projectGlossary: z.object({
        preferred: z.array(z.string().min(1).max(300)).max(200),
        protectedTerms: z.array(z.string().min(1).max(300)).max(200),
        forbidden: z.array(z.string().min(1).max(300)).max(200),
        allowedEnglish: z.array(z.string().min(1).max(300)).max(200),
      }),
    }),
    publishing: z.object({
      publicWebsiteUrl: z.string().max(1000),
    }),
  }),
});

export const listProjects = createServerFn({ method: "GET" }).handler(async () => {
  const server = await import("@/modules/studio/infrastructure/studio.server");
  return server.listProjectsServer();
});

export const getProjectDashboard = createServerFn({ method: "POST" })
  .validator(projectSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.getProjectDashboardServer(data.projectId);
  });

export const syncProject = createServerFn({ method: "POST" })
  .validator(syncSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.syncProjectServer(data.projectId, Boolean(data.force));
  });

export const writeNextChapter = createServerFn({ method: "POST" })
  .validator(writeSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.writeNextChapterServer(data.projectId, data.instruction ?? "", data.provider, data.apiKey ?? "");
  });

export const prepareChapterPlan = createServerFn({ method: "POST" })
  .validator(chapterPlanSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.prepareChapterPlanServer(data.projectId, data.chapter, data.instruction ?? "", data.provider, data.apiKey ?? "");
  });

export const approveChapterPlan = createServerFn({ method: "POST" })
  .validator(chapterActionSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.approveChapterPlanServer(data.projectId, data.chapter);
  });

export const approveChapter = createServerFn({ method: "POST" })
  .validator(chapterAiActionSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.approveChapterServer(data.projectId, data.chapter, data.provider, data.apiKey ?? "");
  });

export const readProjectFile = createServerFn({ method: "POST" })
  .validator(readSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.readProjectFileServer(data.projectId, data.path);
  });

export const createCodexJob = createServerFn({ method: "POST" })
  .validator(codexJobSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.createCodexJobServer(data.projectId, data.title ?? "", data.prompt);
  });

export const runCodexJob = createServerFn({ method: "POST" })
  .validator(codexRunSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.runCodexJobServer(data.projectId, data.jobId);
  });

export const saveStudioSettings = createServerFn({ method: "POST" })
  .validator(settingsSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.updateProjectSettingsServer(data.projectId, data.settings);
  });

export const testOllamaConnection = createServerFn({ method: "POST" })
  .validator(projectSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.testOllamaServer(data.projectId);
  });

export const syncCharacterState = createServerFn({ method: "POST" }).validator(characterSyncSchema).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/studio.server"); return server.syncCharacterStateServer(data.projectId, data.name, data.provider, data.apiKey ?? "");
});

export const syncTimelineState = createServerFn({ method: "POST" }).validator(timelineSyncSchema).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/studio.server"); return server.syncTimelineStateServer(data.projectId, data.provider, data.apiKey);
});

export const saveAuthorProjectionCorrection = createServerFn({ method: "POST" })
  .validator(projectionCorrectionSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/chapter-projection-corrections.server");
    return server.saveAuthorProjectionCorrectionServer(data.projectId, data);
  });

export const runStoryDoctor = createServerFn({ method: "POST" })
  .validator(z.object({ projectId: z.string().min(1), fix: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.runStoryDoctorServer(data.projectId, Boolean(data.fix));
  });

export const runSemanticAudit = createServerFn({ method: "POST" })
  .validator(auditRangeSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.runSemanticAuditServer(data.projectId, data.from, data.to, Boolean(data.ai));
  });

export const runStyleAudit = createServerFn({ method: "POST" })
  .validator(styleAuditSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.runStyleAuditServer(data.projectId, data.source ?? "drafts", data.from, data.to);
  });

export const approveNarrativeRebase = createServerFn({ method: "POST" })
  .validator(narrativeRebaseSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.approveNarrativeRebaseServer(data.projectId, data.reason);
  });


export const listIdeas = createServerFn({ method: "POST" })
  .validator(ideaListSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.listIdeasServer(data.projectId, data.status, data.type, data.role, data.creativeScope, Boolean(data.includeArchive));
  });

export const addIdea = createServerFn({ method: "POST" })
  .validator(ideaMutationSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.addIdeaServer(data.projectId, data);
  });

export const editIdea = createServerFn({ method: "POST" })
  .validator(ideaMutationSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.editIdeaServer(data.projectId, data);
  });

export const deleteIdea = createServerFn({ method: "POST" })
  .validator(ideaMutationSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/studio.server");
    return server.deleteIdeaServer(data.projectId, data.id ?? "", Boolean(data.hard));
  });


export const createProjectFromWorkspaceIdea = createServerFn({ method: "POST" })
  .validator(workspaceIdeaProjectSchema)
  .handler(async ({ data }) => {
    const bootstrap = await import("@/modules/studio/infrastructure/project-bootstrap.server");
    return bootstrap.bootstrapProjectFromWorkspaceIdea(data.idea as never);
  });
