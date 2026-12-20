import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";

const providerSchema = z.enum(["ollama", "openai", "anthropic"]);
const projectSchema = z.object({ projectId: z.string().min(1) });
const workspaceSchema = z.object({ projectId: z.string().min(1), chapter: z.number().int().positive().optional() });

export const getAuthoringWorkspace = createServerFn({ method: "POST" })
  .validator(workspaceSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.ensureAuthoringWorkspaceServer(data.projectId, data.chapter);
  });

export const saveAuthorDraft = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    draftPath: z.string().min(1),
    content: z.string().max(1_000_000),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.saveAuthorDraftServer(data.projectId, data.draftPath, data.content);
  });

export const getAiSettings = createServerFn({ method: "POST" })
  .validator(projectSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.getAiSettingsServer(data.projectId);
  });

export const scanOllamaModels = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    baseUrl: z.string().min(1).max(500),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.scanOllamaModelsServer(data.projectId, data.baseUrl);
  });

export const saveAiSettings = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    settings: z.object({
      defaultProvider: providerSchema,
      ollama: z.object({ baseUrl: z.string().min(1).max(500), model: z.string().min(1).max(200) }),
      openai: z.object({ model: z.string().min(1).max(200) }),
      anthropic: z.object({ model: z.string().min(1).max(200) }),
    }),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.saveAiSettingsServer(data.projectId, data.settings);
  });

export const testAiProvider = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    provider: providerSchema,
    apiKey: z.string().max(2000).optional(),
    model: z.string().min(1).max(200).optional(),
    baseUrl: z.string().min(1).max(500).optional(),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.testAiProviderServer(data.projectId, data.provider, data.apiKey ?? "", { model: data.model, baseUrl: data.baseUrl });
  });

export const chatWithAuthorAi = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    requestId: z.string().min(8).max(200),
    provider: providerSchema.optional(),
    model: z.string().min(1).max(300).optional(),
    apiKey: z.string().max(2000).optional(),
    chapter: z.number().int().positive(),
    draftPath: z.string().min(1),
    content: z.string().max(1_000_000),
    selectionStart: z.number().int().min(0),
    selectionEnd: z.number().int().min(0),
    selectedText: z.string().max(100_000).optional(),
    message: z.string().min(1).max(20_000),
    messageIsPreset: z.boolean().optional(),
    conversationLanguage: z.string().max(24).optional(),
    outputLanguage: z.string().max(24).optional(),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    const { resolveServerSession } = await import("@/modules/auth/server/auth-session.server");
    let authorConversationEnabled = false;
    try {
      const authHeaders = new Headers();
      const session = await resolveServerSession(getRequest(), authHeaders);
      const refreshedCookies = authHeaders.getSetCookie();
      if (refreshedCookies.length) setResponseHeader("set-cookie", refreshedCookies);
      authorConversationEnabled = session.browserSession.user.vietnameseAuthorConversationEnabled === true;
    } catch {
      // Local AI still works without a Cloud session; the skill stays off.
    }
    return server.chatWithAuthorAiServer({ ...data, authorConversationEnabled });
  });

export const cancelAuthorAi = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    requestId: z.string().min(8).max(200),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.cancelAuthorAiServer(data.projectId, data.requestId);
  });

export const rollbackAuthorAiRevision = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    draftPath: z.string().min(1),
    revisionId: z.string().min(1).max(300),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.rollbackAuthorAiRevisionServer(data.projectId, data.draftPath, data.revisionId);
  });

export const listPendingCorrectionExperiences = createServerFn({ method: "POST" })
  .validator(projectSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/correction-experience-outbox.server");
    return server.listPendingCorrectionExperiencesServer(data.projectId);
  });

export const acknowledgeCorrectionExperience = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    requestId: z.string().min(8).max(200),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/correction-experience-outbox.server");
    return server.acknowledgeCorrectionExperienceServer(data.projectId, data.requestId);
  });

export const discardPendingCorrectionExperiences = createServerFn({ method: "POST" })
  .validator(projectSchema)
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/correction-experience-outbox.server");
    return server.discardPendingCorrectionExperiencesServer(data.projectId);
  });


const sceneBeatSchema = z.object({
  id: z.string().min(1).max(120),
  order: z.number().int().positive(),
  type: z.enum(["action", "reaction", "dialogue", "revelation", "decision", "reversal", "escalation"]),
  intent: z.string().max(20_000),
  outcome: z.string().max(20_000),
  characterIds: z.array(z.string().max(300)).max(100),
  canonNodeIds: z.array(z.string().max(300)).max(200),
  status: z.enum(["planned", "partial", "satisfied", "deviated"]),
  locked: z.boolean(),
});

const sceneSchema = z.object({
  id: z.string().min(1).max(120),
  order: z.number().int().positive(),
  title: z.string().max(500),
  pov: z.string().max(500),
  location: z.string().max(1000),
  timeAnchor: z.string().max(1000),
  purpose: z.string().max(20_000),
  entryState: z.string().max(20_000),
  characterDesire: z.string().max(20_000),
  resistance: z.string().max(20_000),
  turn: z.string().max(20_000),
  exitState: z.string().max(20_000),
  characterIds: z.array(z.string().max(300)).max(100),
  canonNodeIds: z.array(z.string().max(300)).max(200),
  status: z.enum(["planned", "writing", "written", "approved"]),
  beats: z.array(sceneBeatSchema).max(100),
});

export const getChapterScenePlan = createServerFn({ method: "POST" })
  .validator(z.object({ projectId: z.string().min(1), chapter: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/scene-plan.server");
    return server.getChapterScenePlanServer(data.projectId, data.chapter);
  });

export const saveChapterScenePlan = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    chapter: z.number().int().positive(),
    plan: z.object({
      schemaVersion: z.literal("1.0").optional(),
      kind: z.literal("chapter-scene-plan").optional(),
      chapter: z.number().int().positive().optional(),
      title: z.string().max(500).optional(),
      source: z.enum(["chapter-card", "author", "ai", "migration"]).optional(),
      scenes: z.array(sceneSchema).min(1).max(80),
    }),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/scene-plan.server");
    return server.saveChapterScenePlanServer(data.projectId, data.chapter, data.plan);
  });


export const generateChapterScenePlan = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    provider: providerSchema.optional(),
    model: z.string().min(1).max(300).optional(),
    apiKey: z.string().max(2000).optional(),
    chapter: z.number().int().positive(),
    instruction: z.string().max(20_000).optional(),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/authoring/infrastructure/authoring.server");
    return server.generateChapterScenePlanServer(data);
  });
