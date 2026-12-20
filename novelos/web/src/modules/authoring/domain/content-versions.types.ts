export type ChapterContentVersion = {
  path: string;
  name: string;
  chapter: number;
  kind: "raw" | "ready";
  version: number | null;
  segment: number | null;
  size: number;
  modifiedAt: string;
  active: boolean;
};

export type ChapterContentVersionsView = {
  chapter: number;
  draftPath: string | null;
  draftModifiedAt: string | null;
  raw: ChapterContentVersion[];
  ready: ChapterContentVersion[];
  activeReadyPath: string | null;
  activeWebPath: string | null;
};
