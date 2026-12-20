import { AlertTriangle, Check, FileDiff, Loader2, Pencil, Save, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  REJECT_REASON_CODES,
  type RejectReasonCode,
  type ResourceFeedbackInput,
  type StoryReviewDetail,
  type StoryVersionHistory,
} from "@/modules/reviews/domain/review.types";
import { markdownToRichHtml } from "@/modules/authoring/presentation/utils/rich-markdown";
import { MarkdownPreviewEditor } from "@/modules/studio/presentation/components/file-viewers/MarkdownPreviewEditor";
import { Panel } from "@/modules/studio/presentation/components/StudioUi";
import { ReviewDiffViewer } from "@/modules/reviews/presentation/components/ReviewDiffViewer";
import { ReviewResourceList } from "@/modules/reviews/presentation/components/ReviewResourceList";
import { ReviewResourceFeedbackEditor } from "@/modules/reviews/presentation/components/ReviewResourceFeedbackEditor";
import { ReviewVersionHistory } from "@/modules/reviews/presentation/components/ReviewVersionHistory";
import { reviewTypeLabel } from "@/modules/reviews/presentation/review-labels";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDate, formatUiRelativeDate } from "@/shared/i18n/formatters";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { outlineCanonCoverageMissing } from "@/modules/reviews/domain/review-approval-policy.mjs";
import type { LocalReviewSource } from "@/modules/workspace-sync/domain/local-review-source.types";

function proposedJson(detail: StoryReviewDetail) {
  const proposed = detail.proposed;
  return "contentJson" in proposed ? proposed.contentJson : proposed;
}

const CREATIVE_STEP_LABELS: Record<string, [string, string]> = {
  SKILLS: ["Skill sáng tác", "Writing skills"],
  CANON_CONTEXT: ["Đối chiếu canon", "Canon research"],
  OUTLINE: ["Dàn ý", "Outline"],
  SCENE_PLAN: ["Lập cảnh", "Scene planning"],
  WORLD_STATE: ["Đối chiếu diễn tiến thế giới", "World state check"],
  CRITIC_REVISER: ["Phê bình và sửa bản thảo", "Critique and revision"],
  WRITING_EVAL: ["Đánh giá chất lượng", "Writing evaluation"],
  WORLD_DELTA: ["Cập nhật diễn tiến thế giới", "World state update"],
};

const REJECT_REASON_LABELS: Record<RejectReasonCode, [string, string]> = {
  CANON_CONFLICT: ["Xung đột canon", "Canon conflict"],
  VOICE_MISMATCH: ["Sai giọng/văn phong", "Voice mismatch"],
  LOW_ATTRACTION: ["Thiếu sức hút", "Low attraction"],
  OVERTECHNICAL: ["Kỹ thuật hóa", "Overtechnical"],
  PACING: ["Nhịp truyện chưa ổn", "Pacing"],
  CHARACTER_OOC: ["Nhân vật lệch tính cách", "Character out of character"],
  POV_ERROR: ["Sai điểm nhìn", "POV error"],
  REPETITION: ["Lặp ý/tình tiết", "Repetition"],
  STRUCTURE_WEAK: ["Cấu trúc yếu", "Weak structure"],
  WRONG_DIRECTION: ["Sai hướng triển khai", "Wrong direction"],
  RESOURCE_MISMATCH: ["Tài nguyên không phù hợp", "Resource mismatch"],
  AUTHOR_DIRECTION_CHANGE: ["Tác giả đổi hướng", "Author direction changed"],
  OTHER: ["Lý do khác", "Other"],
};

export function ReviewDetailPanel({
  detail,
  localSource,
  localSourceLoading,
  history,
  editContent,
  reviewNote,
  rejectReason,
  reasonText,
  resourceFeedback,
  resourceFeedbackExpanded,
  busy,
  hasContentChange,
  onEditContent,
  onReviewNote,
  onRejectReason,
  onReasonText,
  onResourceFeedback,
  onToggleResourceFeedback,
  onSaveEdit,
  onApprove,
  onReject,
  onOpenTechnical,
}: {
  detail: StoryReviewDetail;
  localSource: LocalReviewSource | null;
  localSourceLoading: boolean;
  history: StoryVersionHistory | null;
  editContent: string;
  reviewNote: string;
  rejectReason: RejectReasonCode | "";
  reasonText: string;
  resourceFeedback: ResourceFeedbackInput[];
  resourceFeedbackExpanded: boolean;
  busy: boolean;
  hasContentChange: boolean;
  onEditContent: (value: string) => void;
  onReviewNote: (value: string) => void;
  onRejectReason: (value: RejectReasonCode | "") => void;
  onReasonText: (value: string) => void;
  onResourceFeedback: (value: ResourceFeedbackInput[]) => void;
  onToggleResourceFeedback: () => void;
  onSaveEdit: () => void;
  onApprove: () => void;
  onReject: () => void;
  onOpenTechnical?: () => void;
}) {
  const { language, t } = useUiLanguage();
  const currentMd = detail.diff?.currentContentMd ?? "";
  const rawJson = proposedJson(detail);
  const creativeWorkflow = rawJson && typeof rawJson === "object" && !Array.isArray(rawJson)
    ? (rawJson as Record<string, unknown>).aiCreativeWorkflow
    : null;
  const authorDirectedWorkflow = creativeWorkflow && typeof creativeWorkflow === "object" && !Array.isArray(creativeWorkflow)
    && (creativeWorkflow as Record<string, unknown>).mode === "AUTHOR_DIRECTED"
    ? creativeWorkflow as Record<string, unknown>
    : null;
  const skippedCreativeSteps = authorDirectedWorkflow && Array.isArray(authorDirectedWorkflow.skippedSteps)
    ? authorDirectedWorkflow.skippedSteps.filter((step): step is string => typeof step === "string")
    : [];
  const missingCanonCoverage = outlineCanonCoverageMissing(detail);
  const creativeDiagnostics = rawJson && typeof rawJson === "object" && !Array.isArray(rawJson)
    && Array.isArray((rawJson as Record<string, unknown>).creativeDiagnostics)
    ? ((rawJson as Record<string, unknown>).creativeDiagnostics as unknown[])
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)))
    : [];
  // Long metadata/warnings live in the info drawer; only a count badge
  // stays on the first screen so the diff itself is visible immediately.
  const warningCount =
    (authorDirectedWorkflow ? 1 : 0) +
    creativeDiagnostics.length +
    (detail.stale ? 1 : 0) +
    (missingCanonCoverage ? 1 : 0);
  // Diff is the main evidence for the decision: shown first, by default.
  const [changesHiddenForId, setChangesHiddenForId] = useState<string | null>(null);
  const showChanges = Boolean(detail.diff && detail.current) && changesHiddenForId !== detail.id;
  // Line-count summary (+added/−removed) shown with the diff toggle right
  // under the proposal title, before the summary, so the scale of the
  // change is visible on the first screen.
  const diffCounts = useMemo(() => {
    if (!detail.diff || !detail.current) return null;
    const remaining = new Map<string, number>();
    for (const line of currentMd.split("\n")) {
      remaining.set(line, (remaining.get(line) ?? 0) + 1);
    }
    let added = 0;
    for (const line of editContent.split("\n")) {
      const left = remaining.get(line) ?? 0;
      if (left > 0) remaining.set(line, left - 1);
      else added += 1;
    }
    let removed = 0;
    for (const left of remaining.values()) removed += left;
    return { added, removed };
  }, [currentMd, detail.current, detail.diff, editContent]);
  const [fullTextForId, setFullTextForId] = useState<string | null>(null);
  const fullTextOpen = fullTextForId === detail.id;
  const [editOpenForId, setEditOpenForId] = useState<string | null>(null);
  const editOpen = editOpenForId === detail.id;
  const [rejectArmedForId, setRejectArmedForId] = useState<string | null>(null);
  const rejectArmed = rejectArmedForId === detail.id;
  const [technicalOpenForId, setTechnicalOpenForId] = useState<string | null>(null);
  const technicalOpen = technicalOpenForId === detail.id;
  const proposedHtml = useMemo(() => markdownToRichHtml(editContent), [editContent]);
  useEffect(() => {
    if (!technicalOpen && !fullTextOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setTechnicalOpenForId(null);
      setFullTextForId(null);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [technicalOpen, fullTextOpen]);
  const humanFields = useMemo(() => {
    if (!rawJson || typeof rawJson !== "object" || Array.isArray(rawJson)) return [];
    const record = rawJson as Record<string, unknown>;
    const wanted: Array<[string, string, string]> = [
      ["title", "Tiêu đề", "Title"],
      ["name", "Tên", "Name"],
      ["summary", "Tóm tắt", "Summary"],
      ["description", "Mô tả", "Description"],
      ["contentMd", "Nội dung", "Content"],
      ["rationale", "Lý do đề xuất", "Rationale"],
    ];
    return wanted
      .map(([key, vi, en]) => ({ label: t(vi, en), value: record[key] }))
      .filter(
        (field): field is { label: string; value: string } =>
          typeof field.value === "string" && field.value.trim().length > 0,
      );
  }, [rawJson, t]);

  const diffToolbar = (
    <div className="mt-2 flex flex-wrap items-center gap-1 border-y border-border py-1">
      {detail.current && (
        <button
          type="button"
          onClick={() => setChangesHiddenForId((value) => value === detail.id ? null : detail.id)}
          aria-expanded={showChanges}
          aria-controls={showChanges ? "review-change-view" : undefined}
          className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
        >
          <FileDiff className="h-4 w-4" />
          {showChanges ? t("Ẩn thay đổi", "Hide changes") : t("Xem thay đổi", "View changes")}
          {diffCounts ? (
            <span className="font-mono text-xs">
              <span className="text-jade">+{diffCounts.added}</span>{" "}
              <span className="text-destructive">−{diffCounts.removed}</span>
            </span>
          ) : null}
        </button>
      )}
      {detail.current && (
        <button
          type="button"
          onClick={() => setFullTextForId(detail.id)}
          aria-haspopup="dialog"
          className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
        >
          {t("Đọc toàn văn", "Read full")}
          <span className="hidden sm:inline">{t("đề xuất", "proposal")}</span>
        </button>
      )}
      {detail.diff && (
        <button
          type="button"
          onClick={() => setEditOpenForId((value) => value === detail.id ? null : detail.id)}
          aria-expanded={editOpen}
          className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
        >
          <Pencil className="h-4 w-4" />
          {editOpen ? t("Đóng chỉnh sửa", "Close editing") : t("Chỉnh sửa", "Edit")}
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          onOpenTechnical?.();
          setTechnicalOpenForId(detail.id);
        }}
        aria-haspopup="dialog"
        aria-label={t(
          "Mở thông tin, cảnh báo và chi tiết đề xuất",
          "Open proposal info, warnings and details",
        )}
        className={`inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade ${
          warningCount > 0
            ? "font-medium text-amber-ink"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        {warningCount > 0 && <AlertTriangle className="h-4 w-4" />}
        {t("Thông tin & cảnh báo", "Info & warnings")}
        {warningCount > 0 && (
          <span className="rounded-full bg-amber-ink/15 px-1.5 py-0.5 text-xs font-semibold">
            {warningCount}
          </span>
        )}
      </button>
    </div>
  );

  return (
    <div className="grid min-w-0 items-start gap-3 pb-36 2xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:pb-0">
      <Panel className="min-w-0">
        <div className="flex flex-wrap items-start gap-2">
          <h2 className="min-w-0 flex-1 font-serif text-xl font-semibold leading-snug text-foreground sm:text-2xl">
            {detail.title}
          </h2>
          {detail.stale && (
            <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded bg-amber-ink/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-ink">
              <AlertTriangle className="h-3 w-3" />
              {t("Cần cập nhật nền", "Needs a fresh base")}
            </span>
          )}
        </div>
        {diffToolbar}
        {detail.summary && (
          <p
            className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground"
            title={detail.summary}
          >
            {detail.summary}
          </p>
        )}

        {detail.diff ? (
          <>

            {!detail.current ? (
              <article
                className="rich-markdown mx-auto mt-3 w-full max-w-[72ch] font-serif text-base leading-8 text-foreground sm:text-[1.0625rem]"
                dangerouslySetInnerHTML={{ __html: proposedHtml }}
              />
            ) : null}

            {detail.current && showChanges && (
              <div id="review-change-view" className="mt-3">
                <h3 className="mb-2 text-sm font-semibold text-foreground">
                  {t("Thay đổi so với bản hiện tại", "Changes from current version")}
                </h3>
                <ReviewDiffViewer current={currentMd} proposed={editContent} />
              </div>
            )}

            {editOpen && (
              <div className="mt-5 border-t border-border pt-4">
                <h3 className="mb-3 text-sm font-semibold text-foreground">
                  {t("Chỉnh sửa trước khi duyệt", "Edit before approval")}
                </h3>
                <MarkdownPreviewEditor
                  key={detail.id}
                  value={editContent}
                  onChange={onEditContent}
                  ariaLabel={t("Chỉnh sửa nội dung đề xuất trước khi duyệt", "Edit proposed content before approval")}
                  rows={18}
                  editorClassName="bg-background p-3 leading-6"
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {detail.stale
                      ? t(
                          "Đề xuất đã cũ. Lưu sẽ tạo bản sửa mới trên dữ liệu đám mây hiện tại; hãy rà soát lại trước khi duyệt.",
                          "This proposal is outdated. Saving creates a new author edit against current Cloud data; review it again before approval.",
                        )
                      : t(
                          "Khi lưu, hệ thống sẽ tạo một bản sửa mới của tác giả và giữ nguyên bản của AI.",
                          "Saving creates a new author edit; the AI version remains unchanged.",
                        )}
                  </p>
                  <button
                    type="button"
                    onClick={onSaveEdit}
                    disabled={busy || (!hasContentChange && !detail.stale)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-secondary disabled:opacity-40"
                  >
                    <Save className="h-4 w-4" />{" "}
                    {detail.stale
                      ? t(
                          "Tạo lại trên bản hiện tại",
                          "Rebase onto current version",
                        )
                      : t("Lưu bản sửa", "Save my edit")}
                  </button>
                </div>
              </div>
            )}
            {fullTextOpen ? (
              <div className="fixed inset-0 z-[82]">
                <button
                  type="button"
                  aria-label={t("Đóng toàn văn đề xuất", "Close full proposal")}
                  onClick={() => setFullTextForId(null)}
                  className="absolute inset-0 bg-black/70"
                />
                <aside
                  role="dialog"
                  aria-modal="true"
                  aria-label={t("Toàn văn đề xuất", "Full proposal")}
                  className="xianxia-sidebar absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-xl border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[min(94vw,42rem)] sm:rounded-none sm:border-l sm:border-t-0"
                >
                  <header className="mb-3 flex items-center justify-between border-b border-border pb-3">
                    <h3 className="min-w-0 truncate text-base font-semibold text-foreground">{detail.title}</h3>
                    <button
                      type="button"
                      onClick={() => setFullTextForId(null)}
                      aria-label={t("Đóng", "Close")}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </header>
                  <article
                    className="rich-markdown mx-auto w-full max-w-[72ch] font-serif text-base leading-8 text-foreground sm:text-[1.0625rem]"
                    dangerouslySetInnerHTML={{ __html: proposedHtml }}
                  />
                </aside>
              </div>
            ) : null}
          </>
        ) : rawJson !== null && rawJson !== undefined ? (
          <div className="mt-3">
            <h3 className="mb-2 text-sm font-semibold text-foreground">
              {t("Nội dung đề xuất", "Proposed content")}
            </h3>
            {humanFields.length > 0 ? (
              <div className="mx-auto grid w-full max-w-[72ch] gap-4">
                {humanFields.map((field) => (
                  <div key={field.label}>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {field.label}
                    </h4>
                    <p className="mt-1 whitespace-pre-wrap font-serif text-base leading-8 text-foreground">
                      {field.value}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm leading-6 text-muted-foreground">
                {t(
                  "Đề xuất này không có phần nội dung dạng văn bản để đọc trực tiếp. Dữ liệu gốc nằm trong mục Thông tin & cảnh báo.",
                  "This proposal has no readable text body. The raw data is under Info & warnings.",
                )}
              </p>
            )}
          </div>
        ) : null}

        {technicalOpen ? (
          <div className="fixed inset-0 z-[82]">
            <button
              type="button"
              aria-label={t("Đóng thông tin và chi tiết", "Close info and details")}
              onClick={() => setTechnicalOpenForId(null)}
              className="absolute inset-0 bg-black/70"
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={t("Thông tin & chi tiết", "Info & details")}
              className="xianxia-sidebar absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-xl border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[min(94vw,42rem)] sm:rounded-none sm:border-l sm:border-t-0"
            >
              <header className="mb-4 flex items-center justify-between border-b border-border pb-3">
                <h3 className="text-base font-semibold text-foreground">
                  {t("Thông tin & chi tiết", "Info & details")}
                </h3>
                <button
                  type="button"
                  onClick={() => setTechnicalOpenForId(null)}
                  aria-label={t("Đóng", "Close")}
                  className="grid h-11 w-11 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
            <div className="grid gap-6">
              <section>
                <h3 className="mb-2 text-sm font-semibold text-foreground">
                  {t("Thông tin đề xuất", "Proposal info")}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-jade/15 px-1.5 py-0.5 text-[11px] font-medium text-jade">
                    {t(...reviewTypeLabel(detail.reviewType, detail.targetType))}
                  </span>
                  {detail.stale && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-ink/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-ink">
                      <AlertTriangle className="h-3 w-3" />
                      {t("Cần cập nhật nền", "Needs a fresh base")}
                    </span>
                  )}
                  <span
                    className="text-[11px] text-muted-foreground/80"
                    title={formatUiDate(detail.createdAt, language)}
                  >
                    {formatUiRelativeDate(detail.createdAt, language)}
                    {" · "}
                    {formatUiDate(detail.createdAt, language)}
                  </span>
                </div>
                {detail.summary && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                    {detail.summary}
                  </p>
                )}
                {missingCanonCoverage && (
                  <p role="alert" className="mt-3 text-sm text-amber-ink">
                    {t(
                      "Dàn ý này thiếu bằng chứng đã đọc canon. Bạn vẫn có thể duyệt và bổ sung liên kết sau.",
                      "This outline lacks canon read evidence. You can still approve it and add links later.",
                    )}
                  </p>
                )}
              </section>
              {authorDirectedWorkflow && (
                <div role="status" className="rounded-md border border-amber-ink/30 bg-amber-ink/10 p-3 text-sm text-foreground">
                  {typeof authorDirectedWorkflow.authorInstruction === "string" && (
                    <p className="mb-2 whitespace-pre-wrap rounded border border-amber-ink/20 bg-background/60 p-2">
                      <span className="font-medium">{t("Chỉ dẫn tác giả mà AI ghi nhận (chưa xác thực):", "Author instruction reported by AI (unverified):")}</span>{" "}
                      {authorDirectedWorkflow.authorInstruction}
                    </p>
                  )}
                  <p className="font-semibold">{t("Bản chương theo chỉ dẫn bỏ qua bước", "Chapter with skipped steps")}</p>
                  <p className="mt-1">{t("AI ghi nhận tác giả yêu cầu bỏ qua:", "AI recorded an author request to skip:")} {skippedCreativeSteps.map((step) =>
                    t(...(CREATIVE_STEP_LABELS[step] ?? [step, step]))).join(", ")}.</p>
                  {authorDirectedWorkflow.continuityStatus === "UNVERIFIED" && (
                    <p className="mt-1">{t("Diễn tiến thế giới chưa được xác minh.", "World continuity has not been verified.")}</p>
                  )}
                  {authorDirectedWorkflow.qualityStatus === "UNREVIEWED" && (
                    <p className="mt-1">{t("Bản thảo chưa qua vòng phê bình và sửa.", "The prose has not gone through critique and revision.")}</p>
                  )}
                  <p className="mt-1">{t("Tác giả có thể duyệt trực tiếp sau khi đọc bản gốc.", "The author can approve directly after reviewing the original draft.")}</p>
                </div>
              )}

              {creativeDiagnostics.length > 0 && (
                <div role="status" className="border-l-2 border-amber-ink/60 bg-amber-ink/[.06] px-3 py-2 text-sm text-amber-ink">
                  <p className="font-medium">{t("Cần xem lại:", "Worth a second look:")}</p>
                  <ul className="mt-1 list-disc pl-5">
                    {creativeDiagnostics.map((item, index) => (
                      <li key={`${String(item.code ?? "warning")}-${index}`}>
                        {String(item.message ?? item.code ?? "")}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2 xl:grid-cols-4">
                <div>
                  <span className="text-muted-foreground/70">{t("Bản nền:", "Base:")}</span>{" "}
                  <span className="break-all font-mono">
                    {detail.baseVersionId ?? "∅"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground/70">{t("Tri thức:", "Knowledge:")}</span>{" "}
                  {detail.knowledgeVersion ?? "∅"}
                </div>
                <div>
                  <span className="text-muted-foreground/70">{t("Đích:", "Target:")}</span>{" "}
                  {localizeUiEnum(detail.targetType, t)}
                </div>
                <div>
                  <span className="text-muted-foreground/70">{t("Ưu tiên:", "Priority:")}</span>{" "}
                  {localizeUiEnum(detail.priority, t)}
                </div>
              </div>

              <section>
                <h3 className="mb-2 text-sm font-semibold text-foreground">
                  {t("Bản trên máy", "Local copy")}
                </h3>
                {localSourceLoading ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    {t(
                      "Đang đọc bản trên máy đã kết nối…",
                      "Reading the connected local copy…",
                    )}
                  </p>
                ) : localSource?.status === "FOUND" ? (
                  <>
                    <p className="mb-3 break-all text-xs text-muted-foreground">{localSource.sourceRef}</p>
                    <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full border border-indigo-ink/25 bg-indigo-ink/10 px-2.5 py-1 text-indigo-ink">
                        {t("Bản trên máy hiện tại", "Current local copy")}
                      </span>
                      {localSource.dirty && (
                        <span className="rounded-full border border-amber-ink/30 bg-amber-ink/10 px-2.5 py-1 text-amber-ink">
                          {t("Có chỉnh sửa trên máy chưa xử lý", "Unresolved local edit")}
                        </span>
                      )}
                      {detail.diff && localSource.content !== currentMd && (
                        <span role="status" className="text-amber-ink">
                          {t(
                            "Bản trên máy khác nội dung hiện tại trên đám mây. Hãy xem cả hai trước khi quyết định.",
                            "The local copy differs from the current Cloud content. Compare both before deciding.",
                          )}
                        </span>
                      )}
                      {detail.diff && localSource.content === currentMd && (
                        <span className="text-muted-foreground">
                          {t(
                            "Bản trên máy khớp nội dung hiện tại trên đám mây.",
                            "The local copy matches the current Cloud content.",
                          )}
                        </span>
                      )}
                    </div>
                    {detail.diff ? (
                      <div className="grid gap-5">
                        <div>
                          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            {t(
                              "Bản trên máy so với nội dung hiện tại trên đám mây",
                              "Local copy vs current Cloud content",
                            )}
                          </h4>
                          <ReviewDiffViewer
                            current={localSource.content}
                            proposed={currentMd}
                            currentLabel={t("Trên máy", "Local")}
                            proposedLabel={t("Đám mây hiện tại", "Cloud current")}
                          />
                        </div>
                        <div>
                          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            {t(
                              "Bản trên máy so với đề xuất của AI",
                              "Local copy vs AI proposal",
                            )}
                          </h4>
                          <ReviewDiffViewer
                            current={localSource.content}
                            proposed={editContent}
                            currentLabel={t("Trên máy", "Local")}
                            proposedLabel={t("Đề xuất của AI", "AI proposal")}
                          />
                        </div>
                      </div>
                    ) : (
                      <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background p-3 text-xs leading-5 text-foreground/80">
                        {localSource.content}
                      </pre>
                    )}
                  </>
                ) : (
                  <p className="text-sm leading-6 text-muted-foreground">
                    {localSource?.status === "PERMISSION_REQUIRED"
                      ? t(
                          "Hãy cấp lại quyền đọc không gian làm việc trên máy trong mục Nguồn và đồng bộ để so sánh bản trên máy.",
                          "Restore local workspace read access in Source & Sync to compare the local copy.",
                        )
                      : localSource?.status === "NOT_MAPPED"
                        ? t(
                            "Bản ghi trên đám mây này chưa được ánh xạ tới tệp trên máy. Hãy đồng bộ từ đám mây về máy để tạo bản đối chiếu.",
                            "This Cloud record has no mapped local file yet. Sync Cloud → Local to create a comparable copy.",
                          )
                        : localSource?.status === "MISSING"
                          ? t(
                              `Không tìm thấy tệp trên máy ${localSource.sourceRef ?? ""}.`,
                              `Local file ${localSource.sourceRef ?? ""} was not found.`,
                            )
                          : localSource?.status === "UNAVAILABLE"
                            ? t(
                                `Không đọc được bản trên máy: ${localSource.message}`,
                                `Could not read the local copy: ${localSource.message}`,
                              )
                            : t(
                                "Chưa kết nối không gian làm việc trên máy tương ứng; hộp duyệt đang hiển thị dữ liệu đám mây.",
                                "The corresponding local workspace is not connected; this inbox currently shows Cloud data.",
                              )}
                  </p>
                )}
              </section>

              {rawJson !== null && rawJson !== undefined && (
                <section>
                  <h3 className="mb-2 text-sm font-semibold text-foreground">
                    {t("Dữ liệu gốc (JSON)", "Raw data (JSON)")}
                  </h3>
                  <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background p-3 text-xs leading-5 text-foreground/80">
                    {JSON.stringify(rawJson, null, 2)}
                  </pre>
                </section>
              )}

              <section>
                <h3 className="mb-2 text-sm font-semibold text-foreground">
                  {t("Nguồn tài nguyên đã dùng", "Resources used")}
                </h3>
                <ReviewResourceList resources={detail.usedResources} />
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold text-foreground">
                  {t("Lịch sử phiên bản", "Version history")}
                </h3>
                <ReviewVersionHistory history={history} />
              </section>
            </div>
            </aside>
          </div>
        ) : null}
      </Panel>

      <aside id="review-author-decision" className="min-w-0 scroll-mt-20 2xl:sticky 2xl:top-4">
        <Panel title={t("Quyết định của tác giả", "Author decision")}>
          <div className="grid gap-2">
            <button
              type="button"
              onClick={onApprove}
              disabled={busy || detail.stale || hasContentChange}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-jade px-3 py-2.5 text-sm font-semibold text-jade-foreground hover:bg-jade/85 disabled:opacity-40"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {t("Duyệt đề xuất", "Approve proposal")}
            </button>
            {!rejectArmed ? (
              <button
                type="button"
                onClick={() => setRejectArmedForId(detail.id)}
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border min-h-11 px-3 py-2.5 text-base text-foreground sm:text-sm hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
              >
                <X className="h-4 w-4" /> {t("Từ chối", "Reject")}
              </button>
            ) : (
              <div className="grid gap-3 rounded-md border border-destructive/25 bg-destructive/[.04] p-3">
                <label className="grid gap-1.5 text-xs text-muted-foreground">
                  <span>
                    {t(
                      "Lý do từ chối (bắt buộc)",
                      "Rejection reason (required)",
                    )}
                  </span>
                  <select
                    value={rejectReason}
                    disabled={busy}
                    onChange={(event) =>
                      onRejectReason(event.target.value as RejectReasonCode | "")
                    }
                    className="rounded-md border border-input bg-background min-h-11 px-3 py-2.5 text-base text-foreground sm:text-sm outline-none transition-colors focus:border-jade disabled:opacity-40"
                  >
                    <option value="">
                      {t("— Chọn lý do —", "— Select a reason —")}
                    </option>
                    {REJECT_REASON_CODES.map((code) => (
                      <option key={code} value={code}>
                        {t(...REJECT_REASON_LABELS[code])}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs text-muted-foreground">
                  <span>
                    {t(
                      "Điều gì cần thay đổi? (không bắt buộc)",
                      "What needs to change? (optional)",
                    )}
                  </span>
                  <input
                    value={reasonText}
                    onChange={(event) => onReasonText(event.target.value)}
                    disabled={busy}
                    maxLength={4000}
                    placeholder={t(
                      "Điều gì cần thay đổi?",
                      "What needs to change?",
                    )}
                    className="rounded-md border border-input bg-background min-h-11 px-3 py-2.5 text-base text-foreground sm:text-sm outline-none transition-colors focus:border-jade disabled:opacity-40"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onReject}
                    disabled={busy || !rejectReason}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive hover:bg-destructive/15 disabled:opacity-40"
                  >
                    <X className="h-4 w-4" /> {t("Xác nhận từ chối", "Confirm rejection")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectArmedForId(null)}
                    disabled={busy}
                    className="inline-flex min-h-11 items-center justify-center rounded-md border border-border px-3 py-2 text-sm text-foreground hover:bg-secondary disabled:opacity-40"
                  >
                    {t("Hủy", "Cancel")}
                  </button>
                </div>
                {!rejectReason && (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "Chọn một lý do để xác nhận từ chối.",
                      "Select a reason to confirm rejection.",
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            {t("Duyệt chưa phải là phát hành.", "Approval is not publication.")}
          </p>
          <label className="mt-4 grid gap-1.5 text-xs text-muted-foreground">
            <span>{t("Ghi chú (không bắt buộc)", "Note (optional)")}</span>
            <textarea
              value={reviewNote}
              onChange={(event) => onReviewNote(event.target.value)}
              rows={3}
              placeholder={t(
                "Nhập nhận xét hoặc yêu cầu chỉnh sửa...",
                "Add a comment or change request...",
              )}
              className="w-full resize-y rounded-md border border-input bg-background p-3 text-base text-foreground outline-none transition-colors focus:border-jade sm:text-sm"
            />
          </label>
          <ReviewResourceFeedbackEditor
            feedback={resourceFeedback}
            disabled={busy}
            expanded={resourceFeedbackExpanded}
            onToggle={onToggleResourceFeedback}
            onChange={onResourceFeedback}
          />
          {detail.stale && (
            <p className="mt-3 text-xs text-amber-ink">
              {t(
                "Không thể duyệt đề xuất đã cũ; hãy từ chối, tạo lại trên bản hiện tại hoặc yêu cầu đề xuất mới.",
                "Outdated proposals cannot be approved; reject it, rebase it, or request a new proposal.",
              )}
            </p>
          )}
          {hasContentChange && (
            <p className="mt-3 text-xs text-amber-ink">
              {t(
                "Hãy lưu bản sửa trước khi duyệt phần đã chỉnh.",
                "Save your edit before approving the edited content.",
              )}
            </p>
          )}
          {missingCanonCoverage && (
            <p role="alert" className="mt-3 text-xs text-amber-ink">
              {t(
                "Dàn ý này thiếu bằng chứng đã đọc canon. Bạn vẫn có thể duyệt và bổ sung liên kết sau.",
                "This outline lacks canon read evidence. You can still approve it and add links later.",
              )}
            </p>
          )}
        </Panel>
      </aside>
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-border bg-popover/95 py-2 pl-3 pr-[4.75rem] pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] backdrop-blur 2xl:hidden">
        <button
          type="button"
          onClick={onApprove}
          disabled={busy || detail.stale || hasContentChange}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-jade px-3 text-sm font-semibold text-jade-foreground hover:bg-jade/85 disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          {t("Duyệt", "Approve")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setRejectArmedForId(detail.id);
            document
              .getElementById("review-author-decision")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm text-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
        >
          <X className="h-4 w-4" />
          {t("Từ chối", "Reject")}
        </button>
      </div>
    </div>
  );
}
