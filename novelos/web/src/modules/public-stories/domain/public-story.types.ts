export type PublicCharacter = {
  name?: string;
  role?: string;
  description?: string;
  imageUrl?: string;
};

export type PublicChapterSummary = {
  id: string;
  storyId: string;
  number: number;
  title: string;
  slug: string;
  excerpt: string | null;
  status: string;
  accessType: "free" | "paid";
  priceCredit: number;
  publishedAt: string | null;
  updatedAt: string;
  language: string;
  isAiTranslated: boolean;
};

export type PublicStorySummary = {
  id: string;
  title: string;
  slug: string;
  authorName: string;
  penName: string | null;
  summary: string | null;
  description: string | null;
  coverUrl: string | null;
  heroUrl: string | null;
  status: string;
  genre: string | null;
  publicChapterCount: number;
  freeChapterCount: number;
  startedAt: string | null;
  copyrightNotice: string | null;
  seoIntro: string | null;
  publicWorldIntro: string | null;
  publicCharacters: PublicCharacter[];
  showAiGeneratedLabel: boolean;
  aiUsagePercent: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PublicStory = PublicStorySummary & {
  chapters: PublicChapterSummary[];
};

export type PublicChapter = PublicChapterSummary & {
  content: string | null;
  access: { canRead: boolean; reason: string };
};

export type ReadingProgress = {
  id: string;
  storySlug: string;
  chapterSlug: string;
  chapterNumber: number;
  chapterTitle: string;
  chapterId: string | null;
  scrollPosition: number;
  completed: boolean;
  readSeconds: number;
  readAt: string | null;
  updatedAt: string;
};
