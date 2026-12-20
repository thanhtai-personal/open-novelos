export type AuthorProjectionCorrection = {
  chapter: number;
  characterId: string;
  characterSourcePath: string;
  sourceHash: string;
  expectedRevision?: number;
  patch: Record<string, string | null>;
  note?: string;
  authorId?: string;
};

export function appendAuthorProjectionCorrection(
  document: { revisions?: unknown[] } | null,
  input: AuthorProjectionCorrection,
  now?: () => string,
): { schemaVersion: string; revisions: Array<Record<string, unknown>> };

export function applyAuthorProjectionCorrections(input: {
  chapter: number;
  sourceHash: string;
  projections: Array<Record<string, any>>;
  characters: Record<string, Record<string, any>>;
  projectionStatus: string;
  document: { revisions?: unknown[] } | null;
}): {
  projections: Array<Record<string, any>>;
  characters: Record<string, Record<string, any>>;
  projectionStatus: string;
  unresolvedCorrections: string[];
};

export function groupAuthorProjectionCorrectionsByChapter(
  document: { revisions?: unknown[] } | null,
): Map<number, { revisions: unknown[] }>;
