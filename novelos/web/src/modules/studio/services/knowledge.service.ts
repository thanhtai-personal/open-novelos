import type { KnowledgeKind } from "@/modules/studio/domain/knowledge.types";
import { knowledgeApi } from "@/modules/studio/api/knowledge.api";

export const knowledgeService = {
  templates(projectId: string) {
    return knowledgeApi.getKnowledgeTemplates({ data: { projectId } });
  },
  previewImport(projectId: string, input: { fileName: string; content: string }) {
    return knowledgeApi.previewKnowledgeImport({ data: { projectId, ...input } });
  },
  saveSource(projectId: string, input: { path: string; content: string; kind: KnowledgeKind }) {
    return knowledgeApi.saveKnowledgeSource({ data: { projectId, ...input } });
  },
  rollback(projectId: string, revisionId: string) {
    return knowledgeApi.rollbackKnowledgeRevision({ data: { projectId, revisionId } });
  },
  search(projectId: string, input: { query: string; categories?: string[]; limit?: number }) {
    return knowledgeApi.searchKnowledgeSections({ data: { projectId, ...input } });
  },
};
