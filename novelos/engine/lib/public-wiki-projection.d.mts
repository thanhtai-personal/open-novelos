export type PublicWikiProjectionWriteResult = {
  file: string;
  unlockedCount: number;
  totalCount: number;
  contiguousActiveChapter: number;
};

export function buildPublicWikiProjection(options?: {
  root?: string;
  runtimeRoot?: string;
  websiteRoot?: string;
  graph?: { nodes?: unknown[]; edges?: unknown[] };
}): Promise<Record<string, unknown> | null>;

export function writePublicWikiProjection(options?: {
  root?: string;
  runtimeRoot?: string;
  websiteRoot?: string;
  graph?: { nodes?: unknown[]; edges?: unknown[] };
}): Promise<PublicWikiProjectionWriteResult | null>;
