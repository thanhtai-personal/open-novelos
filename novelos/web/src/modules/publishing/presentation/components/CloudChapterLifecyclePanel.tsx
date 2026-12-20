import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Radio } from "lucide-react";
import { useEffect, useState } from "react";
import {
  storyPublicationApi,
  type ChapterContentVersion,
} from "@/modules/publishing/api/story-publication.api";
import { ReviewDiffViewer } from "@/modules/reviews/presentation/components/ReviewDiffViewer";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDate } from "@/shared/i18n/formatters";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";

export function CloudChapterLifecyclePanel({
  projectId,
  documentId,
  displayedVersionId,
  canManage,
  disabled,
  onUnsavedChange,
  inDrawer = false,
}: {
  projectId: string;
  documentId: string;
  displayedVersionId?: string | null;
  canManage: boolean;
  disabled: boolean;
  onUnsavedChange?: (unsaved: boolean) => void;
  inDrawer?: boolean;
}) {
  const { language, t } = useUiLanguage();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareId, setCompareId] = useState<string>("");
  const [draftState, setDraftState] = useState<{ versionId: string; contentMd: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const history = useQuery({
    queryKey: ["chapter-content-history", projectId, documentId],
    queryFn: () =>
      storyPublicationApi.listContentVersions(projectId, documentId),
  });
  const selected = useQuery({
    queryKey: ["chapter-content-version", projectId, documentId, selectedId],
    queryFn: () =>
      storyPublicationApi.getContentVersion(projectId, documentId, selectedId!),
    enabled: Boolean(selectedId),
  });
  const comparison = useQuery({
    queryKey: ["chapter-content-version", projectId, documentId, compareId],
    queryFn: () =>
      storyPublicationApi.getContentVersion(projectId, documentId, compareId),
    enabled: Boolean(compareId),
  });

  useEffect(() => {
    setSelectedId(null);
    setCompareId("");
    setDraftState(null);
  }, [documentId]);
  useEffect(() => {
    const versions = history.data?.versions;
    if (
      versions?.length &&
      !versions.some((version) => version.id === selectedId)
    ) {
      setSelectedId(
        history.data?.authorActiveVersionId ??
          history.data?.activePublicVersionId ??
          history.data?.editVersionId ??
          history.data?.rawVersionId ??
          versions[0].id,
      );
    }
  }, [history.data, selectedId]);
  const versions = history.data?.versions ?? [];
  // A slow response for a previously selected version must never be treated as
  // the new selection (especially when that new selection is an editable EDIT).
  const snapshot =
    selectedId &&
    selected.data?.id === selectedId &&
    selected.data.document_id === documentId
      ? selected.data
      : null;
  // A previous request may finish after the author has switched comparison versions.
  const comparedSnapshot =
    compareId &&
    comparison.data?.id === compareId &&
    comparison.data.document_id === documentId
      ? comparison.data
      : null;
  const draft =
    draftState && snapshot && draftState.versionId === snapshot.id
      ? draftState.contentMd
      : (snapshot?.content_md ?? "");
  const unsaved = Boolean(snapshot && draft !== snapshot.content_md);
  useEffect(() => {
    onUnsavedChange?.(unsaved);
    return () => onUnsavedChange?.(false);
  }, [onUnsavedChange, unsaved]);
  const editable =
    snapshot?.version_kind === "EDIT" && snapshot.status === "DRAFT";
  const sourceAllowed =
    snapshot?.version_kind === "EDIT" ||
    (snapshot?.version_kind === "RAW" &&
      history.data?.rawVersionId === snapshot.id) ||
    (snapshot?.version_kind === "APPROVED" &&
      history.data?.legacyApprovedVersionId === snapshot.id) ||
    (snapshot?.version_kind === "WORKING" &&
      snapshot.created_by_type === "AUTHOR" &&
      history.data?.legacyWorkingVersionId === snapshot.id);
  const actionDisabled = disabled || busy !== null || !canManage;
  const canSetActive = (version: ChapterContentVersion) =>
    (version.version_kind === "RAW" && version.status === "RAW") ||
    (version.version_kind === "EDIT" && version.status === "DRAFT") ||
    (version.version_kind === "PUBLIC" && ["PUBLISHED", "SUPERSEDED"].includes(version.status));

  function choose(versionId: string) {
    if (
      unsaved &&
      !window.confirm(
        t("Bỏ nội dung bản đang sửa chưa lưu?", "Discard unsaved edits?"),
      )
    )
      return;
    setSelectedId(versionId);
    setDraftState(null);
    setCompareId("");
    setError("");
    setNotice("");
  }

  function setActive(versionId: string) {
    if (unsaved && !window.confirm(t("Bỏ nội dung bản đang sửa chưa lưu?", "Discard unsaved edits?"))) return;
    void run("author-active", async () => ({
      id: (await storyPublicationApi.activateAuthorView(projectId, documentId, versionId)).authorActiveVersionId,
    }));
  }

  async function run(
    action: string,
    execute: () => Promise<{ id: string | null; reviewFrom?: number | null }>,
  ) {
    setBusy(action);
    setError("");
    setNotice("");
    try {
      const result = await execute();
      setDraftState(null);
      await history.refetch();
      // A chapter's version history, CURRENT record and workspace snapshot
      // use independent caches. Invalidate after every successful write/choice.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["public-stories"] }),
        queryClient.invalidateQueries({ queryKey: ["story-publication", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["cloud-record-version-history", projectId] }),
        queryClient.invalidateQueries({
          queryKey: ["chapter-content-version", projectId, documentId],
          refetchType: "active",
        }),
        queryClient.invalidateQueries({
          predicate: (query) => query.queryKey.includes(projectId)
            && (query.queryKey[0] === "cloud-workspace" || query.queryKey[0] === "cloud-snapshot"),
          refetchType: "active",
        }),
      ]);
      if (result.id) {
        setSelectedId(result.id);
      } else {
        await selected.refetch();
      }
      setNotice(
        result.reviewFrom
          ? t(
              `Đã cập nhật. Cần rà soát continuity từ chương ${result.reviewFrom}.`,
              `Updated. Review continuity from chapter ${result.reviewFrom}.`,
            )
          : t("Đã cập nhật nội dung chương.", "Chapter content updated."),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("Thao tác thất bại.", "Action failed."),
      );
    } finally {
      setBusy(null);
    }
  }

  function branchLabel(version: ChapterContentVersion) {
    if (version.id === history.data?.activePublicVersionId)
      return t("Bản độc giả đang đọc", "Reader version live");
    if (version.id === history.data?.editVersionId)
      return t("Bản đang sửa mới nhất", "Latest edit");
    if (version.id === history.data?.rawVersionId)
      return t("Bản thô hiện tại", "Current raw draft");
    return null;
  }

  if (history.isPending)
    return (
      <p className="p-4 text-sm text-muted-foreground">
        {t("Đang tải lịch sử chương…", "Loading chapter history…")}
      </p>
    );
  if (history.error)
    return (
      <p role="alert" className="p-4 text-sm text-destructive">
        {t("Không đọc được lịch sử chương.", "Could not load chapter history.")}
      </p>
    );

  return (
    <div className={inDrawer ? "mt-3 flex min-h-0 flex-1 flex-col gap-3 max-lg:shrink-0 lg:overflow-hidden" : "mt-4 grid gap-4"}>
      <p className="shrink-0 text-sm font-semibold text-foreground">
        {t("Bản thô → Bản đang sửa → Bản độc giả", "Raw draft → Edit → Reader version")}
      </p>
      <p className="shrink-0 text-xs leading-5 text-muted-foreground">
        {t(
          "Chọn phiên bản để xem hoặc sửa. Đặt làm bản đang dùng để hiện trong trang viết; Phát hành tạo bản độc giả mới từ bản đang dùng. Các phiên bản cũ vẫn được giữ lại.",
          "Select a version to view or edit. Set it as the version in use to show it in the editor; Publish creates a new reader version from it. Earlier versions are preserved.",
        )}
      </p>
      {versions.length === 0 ? (
        <p className="rounded-md border border-border p-4 text-sm text-muted-foreground">
          {t("Chương này chưa có phiên bản nào. Viết hoặc tạo bản thô trước, rồi các bản sửa và bản độc giả sẽ hiện ở đây.", "This chapter has no versions yet. Write or create a raw draft first; edits and reader versions will appear here.")}
        </p>
      ) : null}
      <label className="grid shrink-0 gap-1 text-xs font-medium text-foreground lg:hidden">
        <span>{t("Chọn phiên bản chương", "Choose chapter version")}</span>
        <select
          value={selectedId ?? ""}
          onChange={(event) => choose(event.target.value)}
          className="min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {!selectedId && <option value="">{t("Chọn phiên bản", "Choose a version")}</option>}
          {versions.map((version) => (
            <option key={version.id} value={version.id}>
              {"v" + version.version_number + " · " + localizeUiEnum(version.version_kind, t) + (version.id === history.data?.authorActiveVersionId ? t(" · Đang dùng", " · In use") : "")}
            </option>
          ))}
        </select>
      </label>
      <div className={inDrawer ? "grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]" : "grid min-h-0 gap-4 lg:min-h-[42rem] lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]"}>
        <div className={inDrawer ? "hidden min-h-0 content-start gap-2 overflow-y-auto overscroll-contain pr-1 lg:grid" : "hidden max-h-[75dvh] content-start gap-2 overflow-y-auto overscroll-contain pr-1 lg:grid"}>
      {(["RAW", "EDIT", "PUBLIC", "LEGACY"] as const).map((kind) => {
        const branch = versions.filter((version) =>
          kind === "LEGACY"
            ? version.version_kind === "APPROVED" ||
              version.version_kind === "WORKING"
            : version.version_kind === kind,
        );
        if (!branch.length) return null;
        return (
          <section
            key={kind}
            className="rounded-lg border border-border bg-background/40 p-2"
          >
            <h3 className="text-xs font-semibold tracking-wide text-foreground">
              {localizeUiEnum(kind, t)}{" "}
              <span className="text-muted-foreground">({branch.length})</span>
            </h3>
            <div className="mt-2 grid gap-1.5">
              {branch.map((version) => {
                const isActive = version.id === history.data?.authorActiveVersionId;
                const isDisplayed = version.id === displayedVersionId;
                const pointerLabel = branchLabel(version);
                return (
                  <div key={version.id} className={`overflow-hidden rounded-lg border transition-colors ${isActive ? "border-jade/45 bg-jade/5" : selectedId === version.id ? "border-primary/60 bg-card" : "border-border bg-card/70"}`}>
                    <button
                      type="button"
                      onClick={() => choose(version.id)}
                      aria-pressed={selectedId === version.id}
                      className="w-full px-2.5 py-2 text-left transition-colors hover:bg-jade/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">v{version.version_number}</span>
                        {isDisplayed && <span className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">{t("Trong editor", "In editor")}</span>}
                        {isActive && <span className="inline-flex items-center gap-1 rounded-full border border-jade/30 bg-jade/10 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-jade"><Check className="h-3 w-3" aria-hidden="true" />{t("Đang dùng", "Active")}</span>}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                        {pointerLabel && <span className="text-jade">{pointerLabel}</span>}
                        <span>{localizeUiEnum(version.status, t)}</span>
                      </span>
                      <span className="mt-1 block truncate text-[11px] leading-4 text-muted-foreground/75">
                        {formatUiDate(version.updated_at ?? version.created_at, language)}
                      </span>
                    </button>

                  </div>
                );
              })}
              {!branch.length && (
                <p className="text-xs text-muted-foreground">
                  {t("Chưa có phiên bản.", "No versions yet.")}
                </p>
              )}
            </div>
          </section>
        );
      })}
        </div>
        <div className={inDrawer ? "min-w-0 min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1" : "min-w-0"}>
          {selectedId && selected.isPending && (
            <p className="flex min-h-48 items-center justify-center rounded-md border border-border p-4 text-center text-sm text-muted-foreground lg:min-h-full" role="status">
              {t("Đang tải nội dung phiên bản đã chọn…", "Loading selected version content…")}
            </p>
          )}
          {selected.error && (
            <p className="rounded-md border border-destructive/25 p-3 text-sm text-destructive" role="alert">
              {t("Không tải được nội dung phiên bản. Hãy thử chọn lại.", "Could not load this version. Please select it again.")}
            </p>
          )}
      {snapshot && (
        <section className="min-h-full rounded-lg border border-border bg-card p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold">
              v{snapshot.version_number} · {localizeUiEnum(snapshot.version_kind, t)}{" "}
              {snapshot.active
                ? t("· Bản đang dùng trong trang viết", "· In use in the editor")
                : t("· Chỉ xem, không đổi bản đang dùng", "· Preview only; version in use unchanged")}
            </div>
            <span className="max-w-full truncate text-[11px] text-muted-foreground" title={snapshot.base_version_id ?? undefined}>
              {t("Nguồn", "Source")}: {snapshot.base_version_id?.slice(0, 8) ?? "—"}
            </span>
          </div>
          {actionDisabled || unsaved ? (
            <p role="status" className="mt-3 text-xs text-muted-foreground">
              {unsaved
                ? t("Bạn có thay đổi chưa lưu: lưu bản sửa trước, hoặc bỏ thay đổi, rồi mới đổi/phát hành phiên bản được.", "You have unsaved changes: save the edit or discard it before switching or publishing a version.")
                : busy !== null
                  ? t("Đang xử lý thao tác trước, vui lòng chờ…", "Working on the previous action, please wait…")
                  : !canManage
                    ? t("Bạn đang xem ở chế độ chỉ đọc nên không đổi được phiên bản.", "You are in read-only mode, so versions cannot be changed.")
                    : t("Thao tác tạm khóa trong lúc trang viết đang bận.", "Actions are locked while the editor is busy.")}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {canManage && canSetActive(snapshot) && !snapshot.active && (
              <button
                type="button"
                disabled={actionDisabled || unsaved}
                onClick={() => setActive(snapshot.id)}
                aria-label={t("Đặt v" + snapshot.version_number + " làm bản đang dùng", "Set v" + snapshot.version_number + " as the version in use")}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded border border-jade/40 bg-jade/10 px-3 py-1.5 text-xs font-semibold text-jade hover:bg-jade/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40 sm:min-h-9"
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Đặt làm bản đang dùng", "Use this version")}
              </button>
            )}
            {canManage && sourceAllowed && (
              <button
                type="button"
                disabled={actionDisabled || unsaved}
                onClick={() =>
                  void run("create", async () => ({
                    id: (
                      await storyPublicationApi.createEdit(
                        projectId,
                        documentId,
                        snapshot.id,
                      )
                    ).versionId,
                  }))
                }
                className="min-h-11 w-full rounded border border-jade/40 px-3 py-1.5 text-xs text-jade disabled:opacity-40 sm:min-h-0 sm:w-auto"
              >
                {snapshot.version_kind === "EDIT"
                  ? t("Tạo bản sửa mới", "Create a new edit")
                  : t("Tạo bản sửa từ bản này", "Create an edit from this version")}
              </button>
            )}
            {canManage && editable && (
              <button
                type="button"
                disabled={actionDisabled || !unsaved || !snapshot.updated_at}
                onClick={() =>
                  void run("save", async () => {
                    await storyPublicationApi.saveEdit(
                      projectId,
                      snapshot.id,
                      draft,
                      snapshot.updated_at!,
                    );
                    return { id: null };
                  })
                }
                className="min-h-11 w-full rounded border border-jade/40 bg-jade/10 px-3 py-1.5 text-xs text-jade disabled:opacity-40 sm:min-h-0 sm:w-auto"
              >
                {t("Lưu bản sửa", "Save edit")}
              </button>
            )}
            {canManage && snapshot.active && canSetActive(snapshot) && (
              <button
                type="button"
                disabled={actionDisabled || unsaved}
                onClick={() =>
                  void run("publish", async () => {
                    const result = await storyPublicationApi.publishEdit(
                      projectId,
                      documentId,
                      snapshot.id,
                    );
                    return {
                      id: snapshot.id,
                      reviewFrom: result.downstreamContinuityReviewFromChapter,
                    };
                  })
                }
                className="min-h-11 w-full rounded border border-jade/40 bg-jade/10 px-3 py-1.5 text-xs text-jade disabled:opacity-40 sm:min-h-0 sm:w-auto"
              >
                {t("Phát hành bản đang dùng cho độc giả", "Publish the version in use")}
              </button>
            )}
          </div>
          {editable && canManage ? (
            <textarea
              value={draft}
              onChange={(event) => setDraftState({ versionId: snapshot.id, contentMd: event.target.value })}
              disabled={actionDisabled}
              aria-label={t("Nội dung bản đang sửa", "Edit content")}
              className="mt-3 min-h-[22rem] w-full resize-y rounded border border-border bg-background p-3 font-mono text-xs leading-6 outline-none focus:border-jade lg:min-h-[48dvh]"
            />
          ) : (
            <pre className="mt-3 min-h-[18rem] whitespace-pre-wrap break-words rounded border border-border bg-background p-3 font-sans text-sm leading-6">
              {snapshot.content_md}
            </pre>
          )}
          <label className="mt-3 block text-xs text-muted-foreground">
            {t("So sánh với", "Compare with")}
            <select
              value={compareId}
              onChange={(event) => setCompareId(event.target.value)}
              className="ml-2 rounded border border-border bg-background px-2 py-1"
            >
              <option value="">{t("Chọn phiên bản", "Choose version")}</option>
              {versions
                .filter((version) => version.id !== snapshot.id)
                .map((version) => (
                  <option key={version.id} value={version.id}>
                    v{version.version_number} · {localizeUiEnum(version.version_kind, t)}
                  </option>
                ))}
            </select>
          </label>
          {compareId && comparison.isPending && (
            <p role="status" className="mt-3 text-xs text-muted-foreground">
              {t("Đang tải bản cần so sánh…", "Loading comparison version…")}
            </p>
          )}
          {compareId && comparison.isError && (
            <p role="alert" className="mt-3 text-xs text-destructive">
              {t("Không tải được bản cần so sánh.", "Could not load comparison version.")}
            </p>
          )}
          {comparedSnapshot && (
            <div className="mt-3">
              <ReviewDiffViewer
                current={comparedSnapshot.content_md}
                proposed={draft}
                currentLabel={`v${comparedSnapshot.version_number} · ${localizeUiEnum(comparedSnapshot.version_kind, t)}`}
                proposedLabel={`v${snapshot.version_number} · ${localizeUiEnum(snapshot.version_kind, t)}${unsaved ? t(" · chưa lưu", " · unsaved") : ""}`}
              />
            </div>
          )}
        </section>
      )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs text-jade">
          {notice}
        </p>
      )}
    </div>
  );
}
