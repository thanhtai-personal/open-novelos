import type { SourceChapterSummary } from '@server/root/modules/source-stories/types/SourceChapterSummary.type';

export type SourceChapter = SourceChapterSummary & {
  content: string[];
};
