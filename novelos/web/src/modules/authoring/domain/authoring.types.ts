export type AuthoringProvider = "ollama" | "openai" | "anthropic";

export type SceneBeatStatus = "planned" | "partial" | "satisfied" | "deviated";
export type SceneStatus = "planned" | "writing" | "written" | "approved";

export type AuthorSceneBeat = {
  id: string;
  order: number;
  type: "action" | "reaction" | "dialogue" | "revelation" | "decision" | "reversal" | "escalation";
  intent: string;
  outcome: string;
  characterIds: string[];
  canonNodeIds: string[];
  status: SceneBeatStatus;
  locked: boolean;
};

export type AuthorScene = {
  id: string;
  order: number;
  title: string;
  pov: string;
  location: string;
  timeAnchor: string;
  purpose: string;
  entryState: string;
  characterDesire: string;
  resistance: string;
  turn: string;
  exitState: string;
  characterIds: string[];
  canonNodeIds: string[];
  status: SceneStatus;
  beats: AuthorSceneBeat[];
};

export type NarrativeCursor = {
  sceneId: string | null;
  beatId: string | null;
  sceneOrder: number | null;
  beatOrder: number | null;
  completedSceneIds: string[];
  completedBeatIds: string[];
};

export type ChapterScenePlan = {
  schemaVersion: "1.0";
  kind: "chapter-scene-plan";
  chapter: number;
  title: string;
  source: "chapter-card" | "author" | "ai" | "migration";
  scenes: AuthorScene[];
  cursor: NarrativeCursor;
  updatedAt: string;
};


export type AuthoringWorkspace = {
  chapter: number;
  title: string;
  planStatus: "missing" | "proposal" | "approved" | "canonical";
  draftPath: string;
  rawPath: string | null;
  readyPath: string | null;
  content: string;
  modifiedAt: string | null;
  wordCount: number;
  sourceKind: "manual" | "raw" | "draft";
};

export type AiProviderOption = {
  id: AuthoringProvider;
  label: string;
  configured: boolean;
  available: boolean;
  model: string;
  baseUrl: string;
  error?: string;
};

export type AiModelOption = {
  id: string;
  provider: AuthoringProvider;
  model: string;
  label: string;
};

export type AiSettingsView = {
  defaultProvider: AuthoringProvider;
  providers: AiProviderOption[];
  ollama: {
    baseUrl: string;
    model: string;
    models: string[];
    available: boolean;
    modelInstalled: boolean;
    error?: string;
  };
  openai: { model: string };
  anthropic: { model: string };
};

export type AiSettingsInput = {
  defaultProvider: AuthoringProvider;
  ollama: { baseUrl: string; model: string };
  openai: { model: string };
  anthropic: { model: string };
};

export type OllamaModelScan = {
  baseUrl: string;
  available: boolean;
  models: string[];
  error?: string;
};

export type AiLocalCredentials = {
  openaiApiKey: string;
  anthropicApiKey: string;
};


export type AiUsageView = {
  provider: AuthoringProvider;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  contextUsedTokens: number | null;
  contextWindowTokens: number | null;
  contextPercent: number | null;
  totalDurationMs: number | null;
  loadDurationMs: number | null;
  languageRepaired?: boolean;
};

export type AiContextAuditSnapshot = {
  schemaVersion: "1.0";
  requestId: string;
  preparedAt: string;
  chapter: number;
  taskType: "write_chapter" | "prose_revise";
  provider: AuthoringProvider;
  model: string;
  contextFile: string | null;
  contextChars: number;
  contextSha256: string;
  manuscriptChars: number;
  manuscriptSha256: string;
  selectionChars: number;
  selectionSha256: string;
  instructionSha256: string;
  sceneEnvelopeSha256: string;
  graphContextSha256: string;
  sceneId: string | null;
  beatId: string | null;
  graphContext: {
    schemaVersion: string | null;
    anchorNodeIds: string[];
    outlineNodeIds: string[];
    canonNodeIds: string[];
    contextNodeIds: string[];
    styleNodeIds: string[];
    sourcePaths: string[];
    requiredSourcePaths: string[];
    edgeIds: string[];
    knowledgeVersion: number | null;
    contextChapter: number | null;
    valid: boolean | null;
    errors: string[];
    semanticEvidence: Array<{
      id: string;
      kind: string;
      label: string;
      distance: number | null;
      ownerSources: string[];
    }>;
  };
};

export type AiEditorSuggestion = {
  message: string;
  operation: "none" | "replace_selection" | "replace_document" | "append";
  text: string;
  provider: AuthoringProvider;
  model: string;
  usage?: AiUsageView | null;
  revisionId?: string | null;
  contextAudit?: AiContextAuditSnapshot | null;
  vietnameseFinal?: {
    stage: string;
    mode: string;
    inputHash: string;
    outputHash: string;
    no_material_change: boolean;
    changeSummary: string;
    semanticInvariantsChecked: string[];
    semanticEquivalence: string;
    status?: "APPLIED" | "NO_MATERIAL_CHANGE" | "SKIPPED" | "ROLLED_BACK";
    rollbackReason?: string;
    rejectedCandidateHash?: string;
    changedSpans: Array<{ beforeHash: string; afterHash: string }>;
    sourceVersion: string | null;
  } | null;
  proseReview?: {
    cycles: Array<{
      criticMode: "DIAGNOSE";
      reviserMode: "REWRITE";
      inputVersion: string;
      outputVersion: string;
      diagnosisSummary: string;
      rewriteApplied: true;
    }>;
    finalCritic?: {
      mode: "DIAGNOSE";
      pass: boolean;
      issues: string[];
      severity?: string;
    };
    criticalIssuesRemaining: boolean;
    publicationReady: boolean;
  } | null;
};

export type CorrectionLearningAnalysis = {
  summary: string;
  issueTypes: string[];
  lessons: string[];
};

export type CorrectionLearningChange = {
  type: string;
  location: string;
  before: string;
  after: string;
  reason: string;
};

export type CorrectionLearningCapture = {
  analysis: CorrectionLearningAnalysis;
  changes: CorrectionLearningChange[];
};
