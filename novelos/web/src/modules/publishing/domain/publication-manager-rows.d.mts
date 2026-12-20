import type {
  PublicChapterSnapshot,
  PublishedChapterSummary,
} from "./public-story-publication.types";

export type PublicationManagerRow = {
  number: number;
  title: string;
  excerpt: string;
  content: string;
  documentId?: string;
  approvedVersionId?: string;
  approved: boolean;
  published: boolean;
};

export function buildPublicationManagerRows(
  approvedChapters: PublicChapterSnapshot[],
  publishedChapters: PublishedChapterSummary[],
): PublicationManagerRow[];
