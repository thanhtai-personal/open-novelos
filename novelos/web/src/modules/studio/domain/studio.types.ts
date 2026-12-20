export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };


export type IdeaStatus = "NEW" | "CANDIDATE" | "ADOPTED" | "PARKED" | "REJECTED" | "DELETED";
export type IdeaType = "ARC" | "SCENE" | "FORESHADOW" | "MYSTERY" | "CHARACTER" | "WORLDBUILDING" | "PAYOFF" | "CRAFT" | "OTHER";
export type IdeaPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type IdeaRole = "PROJECT" | "SOURCE_PATTERN";
export type IdeaCreativeScope = "GENERAL" | "WORLD_INITIAL" | "MOTIF" | "SCENE";

export type IdeaRecord = {
  id: string;
  title: string;
  status: IdeaStatus;
  type: IdeaType;
  role: IdeaRole;
  creativeScope: IdeaCreativeScope;
  scope: string;
  priority: IdeaPriority;
  origin: string;
  tags: string;
  ownerLinks: string;
  patternId: string;
  motifFamilies: string;
  storyFunctions: string;
  pressureAxes: string;
  retrievalKeys: string;
  sourceWorks: string;
  useWhen: string;
  avoidWhen: string;
  createdAt?: string;
  updatedAt?: string;
  summary: string;
  storyValue: string;
  constraints: string;
  notes: string;
  file: string;
  archived?: boolean;
};

export type IdeaMutationInput = Partial<Pick<IdeaRecord,
  "id" | "title" | "status" | "type" | "role" | "creativeScope" | "scope" | "priority" | "origin" | "tags" |
  "ownerLinks" | "patternId" | "motifFamilies" | "storyFunctions" | "pressureAxes" | "retrievalKeys" |
  "sourceWorks" | "useWhen" | "avoidWhen" | "summary" | "storyValue" | "constraints" | "notes"
>>;



export type WorkspaceIdeaRecord = IdeaRecord & {
  createdProjectId?: string;
  createdByUserId?: string;
  createdByDisplayName?: string | null;
  createdByEmail?: string | null;
};

export type WorkspaceIdeaMutationInput = IdeaMutationInput & {
  createdProjectId?: string;
};

export type WorkspaceProjectCreateResult = NovelProject & {
  resolvedRoot: string;
  sourceIdeaId: string;
};

export type NovelProject = {
  id: string;
  name: string;
  language: string;
  status: "building" | "paused" | "complete" | string;
  root: string;
  runtimeRoot: string;
  manuscriptRoot: string;
  websiteRoot: string;
  description?: string;
};

export type ProjectFileEntry = {
  path: string;
  name: string;
  size: number;
  modifiedAt: string;
  category?: string;
};

export type RawChapter = {
  path: string;
  name: string;
  chapter: number | null;
  size: number;
  modifiedAt: string;
};

export type ChapterPlanView = {
  status: "missing" | "proposal" | "approved" | "canonical";
  source: "runtime" | "canonical" | null;
  file: string | null;
  title: string | null;
  pov: string | null;
  purpose: string | null;
  beats: string[];
  ending: string | null;
  constraints: string[];
  continuityChecks: string[];
  avoid: string[];
  outlineNodeIds: string[];
  canonNodeIds: string[];
};

export type AuthorWritingPhase =
  | "needs_plan"
  | "plan_review"
  | "ready_to_write"
  | "raw_review";

export type StudioSettingsInput = {
  ollama: {
    baseUrl: string;
    model: string;
    temperature: number;
    numCtx: number;
    timeoutMs: number;
    autoCritique: boolean;
    maxRevisionPasses: number;
  };
  writing: {
    requireScenePlan: boolean;
    requireWritingEval: boolean;
    blockOnCriticalFail: boolean;
    criticalDimensions: string[];
  };
  writingProfile: {
    language: string;
    primaryGenre: string;
    secondaryGenres: string[];
    styleProfile: string[];
    register: string;
    classicalLevel: number;
    hanVietLevel: string;
    englishUsage: string;
    dialogue: string;
    description: string;
    proseDensity: string;
    projectGlossary: {
      preferred: string[];
      protectedTerms: string[];
      forbidden: string[];
      allowedEnglish: string[];
    };
  };
  publishing: {
    publicWebsiteUrl: string;
  };
};



export type StoryGraphNode = {
  id: string;
  kind: string;
  subtype: string;
  label: string;
  status: string;
  provenance: JsonObject;
  data: JsonValue;
};

export type StoryGraphEdge = {
  id: string;
  kind: string;
  from: string;
  to: string;
  scope?: string;
  role?: string;
};

export type StoryGraphView = {
  contentHash?: string;
  snapshotId?: string;
  schemaVersion: string;
  generatedAt: string | null;
  status: string;
  counts: {
    nodes: number;
    edges: number;
    sourceNodes: number;
    outlineNodes: number;
    chapterNodes: number;
    foreshadowNodes: number;
    canonLikeNodes: number;
    criticalIssues: number;
    warnings: number;
    [key: string]: number;
  };
  coverage: {
    indexedSourceFiles: number;
    sourceNodes: number;
    ungraphedSourceFiles: string[];
    pendingSemanticMigrations: JsonObject[];
  };
  linkedLists: {
    outline: Array<{
      parentId?: string | null;
      resolution?: string;
      nodeCount: number;
      headIds: string[];
      tailIds: string[];
      nodeIds: string[];
    }>;
    outlineHierarchy?: {
      roots: string[];
      maxDepth: number;
      parentByChild: Record<string, string>;
      childrenByParent: Record<string, string[]>;
      depths: Record<string, number>;
    };
    chapter: { nodeCount: number; headIds: string[]; tailIds: string[]; nodeIds: string[] };
    /** Explicit current chapter plan; chapter includes approved manuscript history too. */
    chapterPlan?: { nodeCount: number; headIds: string[]; tailIds: string[]; nodeIds: string[] };
  };
  issues: JsonObject[];
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
};

export type StructureHealthRow = {
  path: string;
  kind: string;
  status: "healthy" | "partial" | "quarantined" | string;
  parsedChapterCards: number;
  issues: string[];
  warnings: string[];
};

export type StructureHealthView = {
  status: "healthy" | "warning" | "error" | "unknown" | string;
  generatedAt: string | null;
  counts: { files: number; healthy: number; partial: number; quarantined: number; chapterCards: number; duplicateChapters: number; brokenReferences: number; duplicateDrafts?: number };
  rows: StructureHealthRow[];
  duplicateChapters: JsonObject[];
  brokenReferences: Array<{ source: string; target: string; reason: string }>;
  quarantine: Array<StructureHealthRow & { disposition?: string; recoverBy?: string }>;
};

export type ProjectDashboard = {
  project: NovelProject;
  resolvedRoot: string;
  generatedAt: string;
  preflight: {
    knowledgeVersion: string | null;
    changedFiles: Array<{ path: string; change: string }>;
    derivedRefreshed: boolean;
    derivedGeneratedAt: string | null;
    derivedStale?: boolean;
  };
  knowledge: {
    version: string | null;
    previousVersion: string | null;
    sourceFileCount: number;
    changedFiles: Array<{ path: string; change: string }>;
    generatedAt: string | null;
  };
  cloudSync: import("@/modules/workspace-sync/domain/local-cloud-sync-status.mjs").LocalCloudSyncStatus;
  story: {
    lastCompletedChapter: number;
    maxPlannedChapter: number;
    nextChapter: number;
    nextChapterTitle: string | null;
    pendingRawForNext: RawChapter | null;
    authorPhase: AuthorWritingPhase;
    plan: ChapterPlanView;
  };
  source: {
    fileCount: number;
    sectionCount: number;
    files: Array<{ path: string; category?: string; hash?: string; bytes?: number }>;
  };
  storyGraph: StoryGraphView;
  rawChapters: RawChapter[];
  structureHealth: StructureHealthView;
  artifacts: {
    plans: ProjectFileEntry[];
    drafts: ProjectFileEntry[];
    ready: ProjectFileEntry[];
    audits: ProjectFileEntry[];
    patches: ProjectFileEntry[];
  };
  inspector: {
    findings: JsonObject[];
    timeline: JsonObject[];
    chapterTimeline: {
      sourceKnowledgeVersion: string | null;
      latestChapter: number;
      stale: boolean;
      chapters: JsonObject[];
    };
    foreshadowing: JsonObject[];
    characters: JsonObject[];
    currentState: JsonObject;
  };
  jobs: JsonObject[];
  codex: { available: boolean; version: string };
  ollama: {
    provider?: "ollama" | "openai" | "anthropic" | string;
    available: boolean;
    baseUrl: string;
    model: string;
    modelInstalled: boolean;
    models: string[];
    latencyMs?: number;
    error?: string;
  };
  config: JsonObject | null;
};

export type FilePreview = {
  path: string;
  content: string;
  size: number;
  modifiedAt: string;
};
