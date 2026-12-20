export type KnowledgeKind = "character" | "timeline" | "worldbuilding" | "style" | "reference";

export type KnowledgeImportProposal = {
  fileName: string;
  title: string;
  kind: KnowledgeKind;
  confidence: "high" | "medium" | "low";
  proposedPath: string;
  headings: string[];
  warnings: string[];
  content: string;
};

export type KnowledgeTemplateView = {
  id: string;
  label: string;
  description: string;
  kind: KnowledgeKind;
  proposedPath: string;
  content: string;
};

export type KnowledgeSaveResult = {
  ok: true;
  path: string;
  revisionId: string;
  created: boolean;
  savedAt: string;
};

export type KnowledgeRollbackResult = {
  ok: true;
  path: string;
  restored: boolean;
  deletedCreatedFile: boolean;
  rolledBackAt: string;
};

export type KnowledgeSearchHit = {
  id: string;
  path: string;
  heading: string;
  startLine: number;
  category: string;
  authority: number;
  score: number;
  snippet: string;
  hash?: string | null;
};

export type KnowledgeSearchResult = {
  query: string;
  knowledgeVersion: string | null;
  fileCount: number;
  sectionCount: number;
  results: KnowledgeSearchHit[];
};
