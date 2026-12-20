import type { IdeaCreativeScope, IdeaMutationInput, IdeaRole, IdeaStatus, IdeaType, StudioSettingsInput, WorkspaceIdeaRecord } from "@/modules/studio/domain/studio.types";
import { studioApi } from "@/modules/studio/api/studio.api";

type ProviderInput = {
  provider?: "ollama" | "openai" | "anthropic";
  apiKey?: string;
};

export const studioService = {
  listProjects() {
    return studioApi.listProjects();
  },

  getDashboard(projectId: string) {
    return studioApi.getProjectDashboard({ data: { projectId } });
  },



  listIdeas(projectId: string, input: { status?: IdeaStatus; type?: IdeaType; role?: IdeaRole; creativeScope?: IdeaCreativeScope; includeArchive?: boolean } = {}) {
    return studioApi.listIdeas({ data: { projectId, ...input } });
  },

  addIdea(projectId: string, input: IdeaMutationInput) {
    return studioApi.addIdea({ data: { projectId, ...input } });
  },

  editIdea(projectId: string, input: IdeaMutationInput) {
    return studioApi.editIdea({ data: { projectId, ...input } });
  },

  deleteIdea(projectId: string, id: string, hard = false) {
    return studioApi.deleteIdea({ data: { projectId, id, hard } });
  },

  createProjectFromWorkspaceIdea(idea: WorkspaceIdeaRecord) {
    return studioApi.createProjectFromWorkspaceIdea({ data: { idea } });
  },

  sync(projectId: string, force = true) {
    return studioApi.syncProject({ data: { projectId, force } });
  },

  readFile(projectId: string, path: string) {
    return studioApi.readProjectFile({ data: { projectId, path } });
  },

  prepareChapterPlan(projectId: string, chapter: number, instruction: string, ai: ProviderInput) {
    return studioApi.prepareChapterPlan({
      data: { projectId, chapter, instruction, provider: ai.provider, apiKey: ai.apiKey },
    });
  },

  approveChapterPlan(projectId: string, chapter: number) {
    return studioApi.approveChapterPlan({ data: { projectId, chapter } });
  },

  writeNextChapter(projectId: string, instruction: string, ai: ProviderInput) {
    return studioApi.writeNextChapter({
      data: { projectId, instruction, provider: ai.provider, apiKey: ai.apiKey },
    });
  },

  approveChapter(projectId: string, chapter: number, ai: ProviderInput) {
    return studioApi.approveChapter({
      data: { projectId, chapter, provider: ai.provider, apiKey: ai.apiKey },
    });
  },

  createCodexJob(projectId: string, title: string, prompt: string) {
    return studioApi.createCodexJob({ data: { projectId, title, prompt } });
  },

  runCodexJob(projectId: string, jobId: string) {
    return studioApi.runCodexJob({ data: { projectId, jobId } });
  },

  saveSettings(projectId: string, settings: StudioSettingsInput) {
    return studioApi.saveStudioSettings({ data: { projectId, settings } });
  },

  testOllama(projectId: string) {
    return studioApi.testOllamaConnection({ data: { projectId } });
  },

  syncCharacter(projectId: string, name: string, ai: ProviderInput = {}) {
    return studioApi.syncCharacterState({ data: { projectId, name, ...ai } });
  },

  syncTimeline(projectId: string, ai: ProviderInput = {}) {
    return studioApi.syncTimelineState({ data: { projectId, ...ai } });
  },

  runDoctor(projectId: string, fix = false) {
    return studioApi.runStoryDoctor({ data: { projectId, fix } });
  },

  runSemanticAudit(projectId: string, input: { from?: number; to?: number; ai?: boolean }) {
    return studioApi.runSemanticAudit({ data: { projectId, ...input } });
  },

  runStyleAudit(projectId: string, input: { source?: "drafts" | "ready" | "raw"; from?: number; to?: number }) {
    return studioApi.runStyleAudit({ data: { projectId, ...input } });
  },

  approveNarrativeRebase(projectId: string, reason: string) {
    return studioApi.approveNarrativeRebase({ data: { projectId, reason } });
  },
};
