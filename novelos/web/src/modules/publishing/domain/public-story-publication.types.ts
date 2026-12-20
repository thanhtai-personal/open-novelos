export type PublicChapterSnapshot = {
  documentId?: string;
  approvedVersionId?: string;
  number: number;
  title: string;
  content: string;
  excerpt?: string;
};

export type PublishedChapterSummary = {
  number: number;
  title: string;
  excerpt?: string | null;
};

export type StoryPublicationSettings = {
  projectId: string;
  projectSlug: string;
  storyId: string | null;
  slug: string;
  title: string;
  summary: string | null;
  coverUrl: string | null;
  lifecycleStatus: string;
  isPublic: boolean;
  showAiGeneratedLabel: boolean;
  aiUsagePercent: number;
  publicPublishedAt: string | null;
  publishedChapterNumbers: number[];
  publishedChapterCount: number;
  publishedChapters: PublishedChapterSummary[];
};

export type PublishStoryMetadataInput = {
  title: string;
  summary: string;
  coverUrl: string;
  showAiGeneratedLabel: boolean;
  aiUsagePercent: number;
};

export type PublishStoryChaptersInput = {
  chapters: PublicChapterSnapshot[];
};
