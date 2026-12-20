export type ChapterTimelinePoint = {
  chapter: number;
  title?: string;
  sourceStatus?: string;
  outlineNodeIds?: string[];
  [key: string]: unknown;
};

export type ChapterTimelineCard = {
  title?: string;
  outlineNodeIds?: string[];
  data?: { title?: string; plannedOutlineNodeIds?: string[]; [key: string]: unknown };
  [key: string]: unknown;
};

export function chapterTimelineMatchesChapterList(
  points: readonly ChapterTimelinePoint[],
  cards: ReadonlyMap<number, ChapterTimelineCard>,
): boolean;

export function reconcileChapterTimeline(input: {
  existingPoints?: readonly ChapterTimelinePoint[];
  sources?: readonly { chapter: number; status: string; path?: string; modifiedAt?: string }[];
  cards?: ReadonlyMap<number, ChapterTimelineCard>;
  profilePaths?: ReadonlySet<string> | null;
}): { latestChapter: number; points: ChapterTimelinePoint[]; stale: boolean };
