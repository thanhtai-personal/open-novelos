export type StudioTab =
  | "overview"
  | "outline"
  | "ideas"
  | "reviews"
  | "statistics"
  | "aiConfig"
  | "editor"
  | "publishing"
  | "source"
  | "sync"
  | "style"
  | "plans"
  | "raw"
  | "drafts"
  | "audits"
  | "structure"
  | "state"
  | "library"
  | "worldHistory"
  | "timeline"
  | "foreshadowing"
  | "codex"
  | "patches"
  | "settings";

export type StudioBusyState =
  | "sync"
  | "plan"
  | "approve"
  | "write"
  | "read"
  | "codex"
  | "settings"
  | "ollama"
  | null;

export type StudioRow = Record<string, unknown>;
