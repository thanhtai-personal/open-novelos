export type ChapterAccess = {
  canRead: boolean;
  reason: 'free' | 'purchased' | 'admin' | 'locked' | 'unpublished';
};
