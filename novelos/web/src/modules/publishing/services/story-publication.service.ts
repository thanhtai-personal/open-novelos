import { storyPublicationApi } from "@/modules/publishing/api/story-publication.api";

export const storyPublicationService = {
  listApprovedChapterPage: storyPublicationApi.listApprovedChapterPage,
  get: storyPublicationApi.get,
  publish: storyPublicationApi.publish,
  publishChapters: storyPublicationApi.publishChapters,
  unpublishChapter: storyPublicationApi.unpublishChapter,
  update: storyPublicationApi.update,
  uploadCover: storyPublicationApi.uploadCover,
} as const;
