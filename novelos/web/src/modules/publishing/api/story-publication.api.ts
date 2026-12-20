import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type {
  PublishStoryChaptersInput,
  PublishStoryMetadataInput,
  StoryPublicationSettings,
} from "@/modules/publishing/domain/public-story-publication.types";

export type ChapterContentVersion = {
  id: string;
  version_number: number;
  version_kind: string;
  status: string;
  base_version_id: string | null;
  created_by_type: string;
  change_summary: string | null;
  created_at: string;
  updated_at: string | null;
};

export type ChapterContentHistory = {
  documentId: string;
  chapterNumber: number | null;
  rawVersionId: string | null;
  editVersionId: string | null;
  activePublicVersionId: string | null;
  authorActiveVersionId: string | null;
  legacyApprovedVersionId: string | null;
  legacyWorkingVersionId: string | null;
  versions: ChapterContentVersion[];
};

export type ChapterContentSnapshot = ChapterContentVersion & {
  document_id: string;
  content_md: string;
  content_json: Record<string, unknown> | null;
  active: boolean;
};

export type CloudChapterOwnerPage = {
  page: number;
  pageSize: number;
  total: number;
  chapters: Array<{
    documentId: string;
    title: string;
    chapterNumber: number | null;
    rawVersionId: string | null;
    editVersionId: string | null;
    activePublicVersionId: string | null;
  }>;
};

export type ApprovedChapterPage = {
  page: number;
  pageSize: number;
  total: number;
  chapters: Array<{
    documentId: string;
    approvedVersionId: string;
    number: number;
    title: string;
  }>;
};

export const storyPublicationApi = {
  listApprovedChapterPage(projectKey: string, page: number) {
    return authenticatedApiRequest<ApprovedChapterPage>(
      `/story-publication/${encodeURIComponent(projectKey)}/approved-chapters?page=${page}`,
    );
  },

  listCloudChapters(projectKey: string, page: number, sort?: "asc" | "desc") {
    return authenticatedApiRequest<CloudChapterOwnerPage>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapter-content?page=${page}${sort ? `&sort=${sort}` : ""}`,
    );
  },
  updateChapterTitle(
    projectKey: string,
    documentId: string,
    input: { title: string; chapterNumber?: number },
  ) {
    return authenticatedApiRequest<{ documentId: string; title: string; chapterNumber: number | null }>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${encodeURIComponent(documentId)}/title`,
      { method: "PATCH", body: JSON.stringify(input) },
    );
  },

  listContentVersions(projectKey: string, documentId: string) {
    return authenticatedApiRequest<ChapterContentHistory>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${encodeURIComponent(documentId)}/content-versions`,
    );
  },

  getContentVersion(projectKey: string, documentId: string, versionId: string) {
    return authenticatedApiRequest<ChapterContentSnapshot>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${encodeURIComponent(documentId)}/content-versions/${encodeURIComponent(versionId)}`,
    );
  },

  createEdit(projectKey: string, documentId: string, sourceVersionId: string) {
    return authenticatedApiRequest<{ versionId: string }>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${encodeURIComponent(documentId)}/edits`,
      { method: "POST", body: JSON.stringify({ sourceVersionId }) },
    );
  },

  saveEdit(
    projectKey: string,
    versionId: string,
    contentMd: string,
    expectedUpdatedAt: string,
  ) {
    return authenticatedApiRequest<{ versionId: string; updatedAt: string }>(
      `/story-publication/${encodeURIComponent(projectKey)}/edits/${encodeURIComponent(versionId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ contentMd, expectedUpdatedAt }),
      },
    );
  },

  // The legacy endpoint/body name is retained; the database verifies this is
  // the chapter's selected ACTIVE version (RAW, EDIT, or PUBLIC).
  publishEdit(projectKey: string, documentId: string, editVersionId: string) {
    return authenticatedApiRequest<{
      publicVersionId: string;
      downstreamContinuityReviewFromChapter: number | null;
    }>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${encodeURIComponent(documentId)}/publish-edit`,
      { method: "POST", body: JSON.stringify({ editVersionId }) },
    );
  },

  activateAuthorView(projectKey: string, documentId: string, versionId: string) {
    return authenticatedApiRequest<{ documentId: string; authorActiveVersionId: string; versionKind: string; versionNumber: number }>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${encodeURIComponent(documentId)}/activate-content`,
      { method: "POST", body: JSON.stringify({ versionId }) },
    );
  },

  activatePublic(
    projectKey: string,
    documentId: string,
    publicVersionId: string,
  ) {
    return authenticatedApiRequest<{
      activePublicVersionId: string;
      downstreamContinuityReviewFromChapter: number | null;
    }>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${encodeURIComponent(documentId)}/activate-public`,
      { method: "POST", body: JSON.stringify({ publicVersionId }) },
    );
  },
  get(projectKey: string) {
    return authenticatedApiRequest<StoryPublicationSettings>(
      `/story-publication/${encodeURIComponent(projectKey)}`,
    );
  },

  publish(projectKey: string, input: PublishStoryMetadataInput) {
    return authenticatedApiRequest<StoryPublicationSettings>(
      `/story-publication/${encodeURIComponent(projectKey)}/publish`,
      { method: "POST", body: JSON.stringify(input) },
    );
  },

  publishChapters(projectKey: string, input: PublishStoryChaptersInput) {
    return authenticatedApiRequest<StoryPublicationSettings>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/publish`,
      { method: "POST", body: JSON.stringify(input) },
    );
  },

  unpublishChapter(projectKey: string, chapterNumber: number) {
    return authenticatedApiRequest<StoryPublicationSettings>(
      `/story-publication/${encodeURIComponent(projectKey)}/chapters/${chapterNumber}/unpublish`,
      { method: "POST" },
    );
  },

  update(
    projectKey: string,
    input: Partial<
      Pick<
        StoryPublicationSettings,
        | "title"
        | "summary"
        | "coverUrl"
        | "isPublic"
        | "showAiGeneratedLabel"
        | "aiUsagePercent"
      >
    >,
  ) {
    return authenticatedApiRequest<StoryPublicationSettings>(
      `/story-publication/${encodeURIComponent(projectKey)}`,
      { method: "PATCH", body: JSON.stringify(input) },
    );
  },

  async uploadCover(projectKey: string, file: File) {
    const body = new FormData();
    body.append("file", file);
    return authenticatedApiRequest<{ coverUrl: string }>(
      `/story-publication/${encodeURIComponent(projectKey)}/cover`,
      { method: "POST", body },
    );
  },
} as const;
