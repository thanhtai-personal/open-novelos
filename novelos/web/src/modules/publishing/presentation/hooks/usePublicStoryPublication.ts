import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { storyPublicationService } from "@/modules/publishing/services/story-publication.service";
import { runWithConcurrency } from "@/modules/publishing/domain/publication-concurrency.mjs";
import type { PublicChapterSnapshot } from "@/modules/publishing/domain/public-story-publication.types";
import { normalizeAiUsagePercent } from "@/modules/public-stories/domain/ai-usage-percent.mjs";
import {
  localPublicStorySnapshotQuery,
  storyPublicationQueryKeys,
  storyPublicationSettingsQuery,
} from "@/modules/publishing/queries/story-publication.queries";

const PUBLICATION_CONCURRENCY = 3;

export function usePublicStoryPublication({
  projectKey,
  projectName,
  localProjectId,
  chapters: suppliedChapters,
}: {
  projectKey: string;
  projectName: string;
  localProjectId?: string;
  chapters?: PublicChapterSnapshot[];
}) {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery(
    storyPublicationSettingsQuery(projectKey, Boolean(projectKey)),
  );
  const localSnapshotQuery = useQuery(
    localPublicStorySnapshotQuery(
      localProjectId ?? "",
      Boolean(localProjectId) && suppliedChapters === undefined,
    ),
  );
  const chapters = suppliedChapters ?? localSnapshotQuery.data ?? [];
  const [title, setTitle] = useState(projectName);
  const [summary, setSummary] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [showAiGeneratedLabel, setShowAiGeneratedLabel] = useState(false);
  const [aiUsagePercent, setAiUsagePercent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [chapterBusy, setChapterBusy] = useState<number | "all" | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const settings = settingsQuery.data;
    if (!settings) return;
    setTitle(settings.title || projectName);
    setSummary(settings.summary ?? "");
    setCoverUrl(settings.coverUrl ?? "");
    setShowAiGeneratedLabel(settings.showAiGeneratedLabel);
    setAiUsagePercent(normalizeAiUsagePercent(settings.aiUsagePercent));
  }, [projectName, settingsQuery.dataUpdatedAt]);

  const canPublish = useMemo(
    () => Boolean(projectKey && title.trim() && summary.trim() && coverUrl.trim()),
    [coverUrl, projectKey, summary, title],
  );

  const publishedChapterNumbers = settingsQuery.data?.publishedChapterNumbers ?? [];
  const publishedChapterSet = useMemo(
    () => new Set(publishedChapterNumbers),
    [publishedChapterNumbers],
  );
  const unpublishedApprovedChapters = useMemo(
    () => chapters.filter((chapter) => !publishedChapterSet.has(chapter.number)),
    [chapters, publishedChapterSet],
  );

  function updateAiUsagePercent(value: number) {
    setAiUsagePercent(normalizeAiUsagePercent(value));
  }

  function applySettings(next: Awaited<ReturnType<typeof storyPublicationService.get>>) {
    queryClient.setQueryData(storyPublicationQueryKeys.settings(projectKey), next);
  }

  async function refreshReader() {
    await queryClient.invalidateQueries({ queryKey: ["public-stories"] });
  }

  async function publish() {
    if (!canPublish) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const next = await storyPublicationService.publish(projectKey, {
        title: title.trim(),
        summary: summary.trim(),
        coverUrl: coverUrl.trim(),
        showAiGeneratedLabel,
        aiUsagePercent,
      });
      applySettings(next);
      await refreshReader();
      setNotice("Thông tin truyện đã được public. Hãy chọn ACTIVE cho từng chương rồi bấm Public để cập nhật bản độc giả đọc.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không public được truyện.");
    } finally {
      setBusy(false);
    }
  }

  async function publishChapter(chapter: PublicChapterSnapshot) {
    if (!settingsQuery.data?.isPublic) {
      setError("Hãy public thông tin truyện trước khi public chương.");
      return;
    }
    setChapterBusy(chapter.number);
    setNotice("");
    setError("");
    try {
      const next = await storyPublicationService.publishChapters(projectKey, { chapters: [chapter] });
      applySettings(next);
      await refreshReader();
      setNotice(`Chương ${chapter.number} đã được public lên reader.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Không public được Chương ${chapter.number}.`);
    } finally {
      setChapterBusy(null);
    }
  }

  async function publishAllApproved() {
    if (!settingsQuery.data?.isPublic) {
      setError("Hãy public thông tin truyện trước khi public chương.");
      return;
    }
    if (!unpublishedApprovedChapters.length) return;
    setChapterBusy("all");
    setNotice("");
    setError("");
    try {
      const result = await runWithConcurrency(
        unpublishedApprovedChapters,
        PUBLICATION_CONCURRENCY,
        (chapter) => storyPublicationService.publishChapters(projectKey, { chapters: [chapter] }),
        ({ completed, total }) => {
          setNotice(`Đang public ${completed}/${total} chương từ ACTIVE…`);
        },
      );
      if (result.lastResult) applySettings(result.lastResult);
      await queryClient.invalidateQueries({
        queryKey: storyPublicationQueryKeys.settings(projectKey),
      });
      await refreshReader();
      setNotice(`Đã public ${result.completed} chương từ ACTIVE.`);
    } catch (cause) {
      await queryClient.invalidateQueries({
        queryKey: storyPublicationQueryKeys.settings(projectKey),
      });
      await refreshReader();
      setError(
        cause instanceof Error
          ? `${cause.message}. Các chương đã publish thành công trước lỗi vẫn được giữ lại.`
          : "Không public được toàn bộ chương từ ACTIVE.",
      );
    } finally {
      setChapterBusy(null);
    }
  }

  async function unpublishChapter(chapterNumber: number) {
    setChapterBusy(chapterNumber);
    setNotice("");
    setError("");
    try {
      const next = await storyPublicationService.unpublishChapter(projectKey, chapterNumber);
      applySettings(next);
      await refreshReader();
      setNotice(`Chương ${chapterNumber} đã được ẩn khỏi reader.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Không ẩn được Chương ${chapterNumber}.`);
    } finally {
      setChapterBusy(null);
    }
  }

  async function saveMetadata() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const next = await storyPublicationService.update(projectKey, {
        title: title.trim(),
        summary: summary.trim(),
        coverUrl: coverUrl.trim(),
        showAiGeneratedLabel,
        aiUsagePercent,
      });
      applySettings(next);
      await refreshReader();
      setNotice("Thông tin public đã được cập nhật trên Cloud.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không lưu được thông tin public.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAiGeneratedLabel() {
    const previous = showAiGeneratedLabel;
    const nextValue = !previous;
    setShowAiGeneratedLabel(nextValue);
    if (!settingsQuery.data?.isPublic) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const next = await storyPublicationService.update(projectKey, { showAiGeneratedLabel: nextValue });
      applySettings(next);
      await refreshReader();
      setNotice(nextValue ? "AI Tag đã được bật trên trang đọc." : "AI Tag đã được tắt trên trang đọc.");
    } catch (cause) {
      setShowAiGeneratedLabel(previous);
      setError(cause instanceof Error ? cause.message : "Không cập nhật được AI Tag.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadCover(file: File) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const uploaded = await storyPublicationService.uploadCover(projectKey, file);
      setCoverUrl(uploaded.coverUrl);
      setNotice("Đã tải ảnh bìa lên Cloud.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được ảnh bìa.");
    } finally {
      setBusy(false);
    }
  }

  async function unpublish() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await storyPublicationService.update(projectKey, { isPublic: false });
      applySettings(next);
      await refreshReader();
      setNotice("Truyện đã được ẩn khỏi trang đọc.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể ẩn truyện.");
    } finally {
      setBusy(false);
    }
  }

  return {
    settingsQuery, localSnapshotQuery, settings: settingsQuery.data ?? null, chapters,
    title, summary, coverUrl, showAiGeneratedLabel, aiUsagePercent, busy, chapterBusy, notice, error,
    canPublish, publishedChapterSet, unpublishedApprovedChapters,
    setTitle, setSummary, setCoverUrl, updateAiUsagePercent, toggleAiGeneratedLabel, publish,
    publishChapter, publishAllApproved, unpublishChapter, saveMetadata, uploadCover, unpublish,
  };
}
