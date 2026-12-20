export interface ParsedIdeaResource {
  canonicalId: string;
  sourceKey: string;
  title: string;
  summary: string;
  contentMd: string;
  status: string;
  sourceStatus: string;
  priority: string;
  tags: string[];
  characters: string[];
  locations: string[];
  arcRefs: string[];
  themeRefs: string[];
  origin: string;
  metadata: Record<string, unknown>;
}

export interface ParsedMotifResource {
  sourceKey: string;
  name: string;
  summary: string;
  descriptionMd: string;
  category: string;
  taxonomyKey: string | null;
  indexTerms: string[];
  facetKeys: string[];
  status?: string;
  tags: string[];
  applicableContexts: string[];
  avoidContexts: string[];
  compatibleMotifs: string[];
  conflictingMotifs: string[];
  repetitionFamily: string | null;
}

export function parseIdeaResource(
  content: string,
  sourceRef: string,
): ParsedIdeaResource;
export function parseMotifResources(
  content: string,
  sourceRef: string,
): ParsedMotifResource[];
export function parseSingleMotifResource(
  content: string,
  sourceRef: string,
): ParsedMotifResource;
export function markdownSection(content: string, heading: string): string;
