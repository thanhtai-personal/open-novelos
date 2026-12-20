export type ChapterRegistryRow = {
  chapter: number;
  title: string;
  summary: string;
  pov: string;
  ending: string;
  constraints: string;
  sourcePath?: string | null;
  outlineNodeIds?: string[];
};

export type ChapterRegistryVersion = {
  id: string;
  path: string;
  createdAt: string;
  rowCount: number;
  stale: boolean;
};

export type ChapterRegistryView = {
  draftRows: ChapterRegistryRow[];
  sourceRows: ChapterRegistryRow[];
  readyVersions: ChapterRegistryVersion[];
  draftUpdatedAt: string | null;
  sourceChanged: boolean;
  sourceFingerprint: string;
  draftDirty: boolean;
  draftSourceChanged: boolean;
};
