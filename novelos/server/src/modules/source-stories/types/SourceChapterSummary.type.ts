import type { SourceChapterVisibility } from '@server/root/modules/source-stories/types/SourceChapterVisibility.type';

export type SourceChapterSummary = {
  accessType: string;
  edition: 'translation';
  id: string;
  isAiTranslated: boolean;
  language: string;
  number: number;
  priceCredit: number;
  slug: string;
  title: string;
  visibility: SourceChapterVisibility;
};
