import {
  getKnowledgeTemplates,
  previewKnowledgeImport,
  rollbackKnowledgeRevision,
  saveKnowledgeSource,
  searchKnowledgeSections,
} from "@/modules/studio/infrastructure/knowledge.functions";

export const knowledgeApi = {
  getKnowledgeTemplates,
  previewKnowledgeImport,
  rollbackKnowledgeRevision,
  saveKnowledgeSource,
  searchKnowledgeSections,
} as const;
