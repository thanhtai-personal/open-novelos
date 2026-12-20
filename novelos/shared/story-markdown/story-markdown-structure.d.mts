export interface StoryClassification {
  kind: "DOCUMENT" | "ENTITY";
  type: string;
  status: string;
  authority: string;
}

export interface SourceSemantics {
  sourceStatus: string;
  lifecycleStatus: string;
  authority: string;
  isCurrent: boolean;
  fields: Record<string, string>;
}

export function parseMarkdownFields(content: string): Record<string, string>;
export function parseSourceSemantics(content: string, title?: string): SourceSemantics;
export function parseDocumentContent(
  content: string,
  classification: StoryClassification,
  sourceRef: string,
  title: string,
): Record<string, unknown>;
export function parseEntityData(
  content: string,
  classification: StoryClassification,
  sourceRef: string,
  title: string,
): Record<string, unknown>;
export function parseContextSegments(content: string): Array<{
  content: string;
  policy: {
    authorOnly: boolean;
    availableFromChapter: number | null;
    povRevealFromChapter: number | null;
  };
}>;
export function filterGptVisibleMarkdown(
  content: string,
  options?: { chapterNumber?: number },
): string;
export function publicStructuredData<T>(value: T): T;
export function parseMarkdownTables(content: string): Array<{
  heading: string;
  rows: Array<Record<string, string>>;
}>;
