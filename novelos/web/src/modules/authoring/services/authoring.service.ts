import type { AiSettingsInput, AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import { authoringApi } from "@/modules/authoring/api/authoring.api";

export const authoringService = {
  workspace(projectId: string, chapter?: number) {
    return authoringApi.getAuthoringWorkspace({ data: { projectId, ...(chapter ? { chapter } : {}) } });
  },
  saveDraft(projectId: string, draftPath: string, content: string) {
    return authoringApi.saveAuthorDraft({ data: { projectId, draftPath, content } });
  },
  scenePlan(projectId: string, chapter: number) {
    return authoringApi.getChapterScenePlan({ data: { projectId, chapter } });
  },
  saveScenePlan(projectId: string, chapter: number, plan: Parameters<typeof authoringApi.saveChapterScenePlan>[0]["data"]["plan"]) {
    return authoringApi.saveChapterScenePlan({ data: { projectId, chapter, plan } });
  },
  generateScenePlan(input: Parameters<typeof authoringApi.generateChapterScenePlan>[0]["data"]) {
    return authoringApi.generateChapterScenePlan({ data: input });
  },
  aiSettings(projectId: string) {
    return authoringApi.getAiSettings({ data: { projectId } });
  },
  saveAiSettings(projectId: string, settings: AiSettingsInput) {
    return authoringApi.saveAiSettings({ data: { projectId, settings } });
  },
  scanOllamaModels(projectId: string, baseUrl: string) {
    return authoringApi.scanOllamaModels({ data: { projectId, baseUrl } });
  },
  testProvider(projectId: string, provider: AuthoringProvider, input: { apiKey?: string; model?: string; baseUrl?: string } = {}) {
    return authoringApi.testAiProvider({ data: { projectId, provider, ...input } });
  },
  chat(input: Parameters<typeof authoringApi.chatWithAuthorAi>[0]["data"]) {
    return authoringApi.chatWithAuthorAi({ data: input });
  },
  cancel(projectId: string, requestId: string) {
    return authoringApi.cancelAuthorAi({ data: { projectId, requestId } });
  },
  rollbackAiRevision(projectId: string, draftPath: string, revisionId: string) {
    return authoringApi.rollbackAuthorAiRevision({ data: { projectId, draftPath, revisionId } });
  },
  pendingCorrectionExperiences(projectId: string) {
    return authoringApi.listPendingCorrectionExperiences({ data: { projectId } });
  },
  acknowledgeCorrectionExperience(projectId: string, requestId: string) {
    return authoringApi.acknowledgeCorrectionExperience({ data: { projectId, requestId } });
  },
  discardPendingCorrectionExperiences(projectId: string) {
    return authoringApi.discardPendingCorrectionExperiences({ data: { projectId } });
  },
  contentVersions(projectId: string, chapter: number) {
    return authoringApi.getChapterContentVersions({ data: { projectId, chapter } });
  },
  resetDraftFromRaw(projectId: string, chapter: number) {
    return authoringApi.resetDraftFromRaw({ data: { projectId, chapter } });
  },
  publishDraftToReady(projectId: string, chapter: number) {
    return authoringApi.publishDraftToReady({ data: { projectId, chapter } });
  },
  activateReady(projectId: string, chapter: number, readyPath: string) {
    return authoringApi.activateReadyChapter({ data: { projectId, chapter, readyPath } });
  },
};
