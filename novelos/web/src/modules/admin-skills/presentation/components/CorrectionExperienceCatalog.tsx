import { createPortal } from "react-dom";
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Database,
  X,
} from "lucide-react";
import type {
  CorrectionExperienceDetail,
  CorrectionExperienceFilters,
  CorrectionExperiencePage,
} from "@/modules/admin-skills/domain/correction-learning.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ListPagination } from "@/shared/presentation/ListPagination";

const inputClass =
  "min-h-10 w-full rounded-md border border-input bg-background/60 px-3 py-2 text-sm text-foreground";

export function CorrectionExperienceCatalog({
  page,
  filters,
  selectedId,
  selectedIds,
  detail,
  loadingDetail,
  disabled,
  onFilter,
  onPage,
  onSelect,
  onToggle,
  onTogglePage,
  onClearSelected,
  onCloseDetail,
}: {
  page: CorrectionExperiencePage;
  filters: CorrectionExperienceFilters;
  selectedId: string | null;
  selectedIds: Set<string>;
  detail: CorrectionExperienceDetail | null;
  loadingDetail: boolean;
  disabled: boolean;
  onFilter: <K extends keyof CorrectionExperienceFilters>(
    key: K,
    value: CorrectionExperienceFilters[K],
  ) => void;
  onPage: (page: number) => void;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onTogglePage: () => void;
  onClearSelected: () => void;
  onCloseDetail: () => void;
}) {
  const { t } = useUiLanguage();
  const eligibleItems = page.items.filter(
    (item) => item.captureStatus === "CAPTURED",
  );
  const allPageSelected =
    eligibleItems.length > 0 &&
    eligibleItems.every((item) => selectedIds.has(item.id));
  return (
    <section className="rounded-xl border border-border/70 bg-card/70">
      <div className="border-b border-border/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-foreground">
              {t("Kho yêu cầu sửa", "Correction evidence")}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                `${page.total} bản ghi riêng tư, chỉ quản trị viên và tiến trình tổng hợp được đọc`,
                `${page.total} private records, readable only by admins and synthesis`,
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-primary/25 bg-primary/5 px-3 py-1 text-xs text-primary">
              {t(`${selectedIds.size} đã chọn`, `${selectedIds.size} selected`)}
            </span>
            {selectedIds.size ? (
              <button
                type="button"
                onClick={onClearSelected}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {t("Bỏ chọn", "Clear")}
              </button>
            ) : null}
          </div>
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          <FilterInput
            label={t("Mã dự án", "Project ID")}
            value={filters.projectId}
            onChange={(value) => onFilter("projectId", value)}
          />
          <FilterInput
            label={t("Mã tác giả", "Author ID")}
            value={filters.authorUserId}
            onChange={(value) => onFilter("authorUserId", value)}
          />
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t("Trạng thái ghi nhận", "Capture status")}
            <select
              className={inputClass}
              value={filters.captureStatus}
              onChange={(event) =>
                onFilter("captureStatus", event.target.value)
              }
            >
              <option value="">{t("Tất cả", "All")}</option>
              {["CAPTURED", "MISSING", "INVALID", "AI_FAILED", "PENDING"].map(
                (status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ),
              )}
            </select>
          </label>
          <FilterInput
            label={t("Loại vấn đề", "Issue type")}
            value={filters.issueType}
            onChange={(value) => onFilter("issueType", value)}
          />
          <FilterInput
            label={t("Nhà cung cấp", "Provider")}
            value={filters.provider}
            onChange={(value) => onFilter("provider", value)}
          />
          <FilterInput
            label={t("Mô hình", "Model")}
            value={filters.model}
            onChange={(value) => onFilter("model", value)}
          />
          <FilterInput
            type="date"
            label={t("Từ ngày", "From date")}
            value={filters.createdFrom}
            onChange={(value) => onFilter("createdFrom", value)}
          />
          <FilterInput
            type="date"
            label={t("Đến ngày", "To date")}
            value={filters.createdTo}
            onChange={(value) => onFilter("createdTo", value)}
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[54rem] text-left text-sm">
          <thead className="border-b border-border/70 text-xs text-muted-foreground">
            <tr>
              <th className="w-12 p-3">
                <input
                  type="checkbox"
                  aria-label={t("Chọn toàn bộ trang", "Select page")}
                  checked={allPageSelected}
                  disabled={disabled || eligibleItems.length === 0}
                  onChange={onTogglePage}
                />
              </th>
              <th className="p-3">{t("Nguồn", "Source")}</th>
              <th className="p-3">{t("Phân loại", "Classification")}</th>
              <th className="p-3">{t("AI", "AI")}</th>
              <th className="p-3">{t("Trạng thái", "Status")}</th>
              <th className="w-10 p-3" />
            </tr>
          </thead>
          <tbody>
            {page.items.map((item) => (
              <tr
                key={item.id}
                className={`border-b border-border/50 transition-colors hover:bg-card/60 ${selectedId === item.id ? "bg-primary/5" : ""}`}
              >
                <td className="p-3 align-top">
                  <input
                    type="checkbox"
                    aria-label={t("Chọn kinh nghiệm", "Select evidence")}
                    checked={selectedIds.has(item.id)}
                    disabled={disabled || item.captureStatus !== "CAPTURED"}
                    title={
                      item.captureStatus !== "CAPTURED"
                        ? t(
                            "Chỉ bản ghi CAPTURED được dùng để tổng hợp",
                            "Only CAPTURED records can be used for synthesis",
                          )
                        : undefined
                    }
                    onChange={() => onToggle(item.id)}
                  />
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    className="text-left"
                    onClick={() => onSelect(item.id)}
                  >
                    <span className="block font-medium text-foreground">
                      {item.documentKind} · {item.taskType}
                    </span>
                    <span className="mt-1 block max-w-80 truncate font-mono text-[11px] text-muted-foreground">
                      {item.sourceRef || item.requestId}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {formatDate(item.createdAt)}
                    </span>
                  </button>
                </td>
                <td className="p-3">
                  <div className="flex max-w-72 flex-wrap gap-1">
                    {item.issueTypes.length ? (
                      item.issueTypes.map((issue) => (
                        <span
                          key={issue}
                          className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {issue}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </div>
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  {item.provider || "—"}
                  <br />
                  {item.model || "—"}
                </td>
                <td className="p-3">
                  <StatusBadge value={item.captureStatus} />
                  {item.isTruncated ? (
                    <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-amber-200">
                      <AlertTriangle className="h-3 w-3" />
                      {t("đã rút gọn", "truncated")}
                    </span>
                  ) : null}
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    aria-label={t("Xem chi tiết", "View detail")}
                    onClick={() => onSelect(item.id)}
                    className="grid h-8 w-8 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!page.items.length && !disabled ? (
          <div className="grid min-h-48 place-items-center p-8 text-center text-sm text-muted-foreground">
            <div>
              <Database className="mx-auto mb-3 h-7 w-7 opacity-60" />
              {t(
                "Không có kinh nghiệm phù hợp bộ lọc.",
                "No evidence matches these filters.",
              )}
            </div>
          </div>
        ) : null}
      </div>
      <div className="px-4 pb-4">
        <ListPagination
          page={filters.page}
          pageSize={filters.pageSize}
          totalItems={page.total}
          disabled={disabled}
          onPageChange={onPage}
        />
      </div>
      <ExperienceDrawer
        detail={detail}
        loading={loadingDetail}
        open={Boolean(selectedId)}
        onClose={onCloseDetail}
      />
    </section>
  );
}

function FilterInput({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      {label}
      <input
        type={type}
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function StatusBadge({ value }: { value: string }) {
  const tone =
    value === "CAPTURED"
      ? "border-jade/30 bg-jade/10 text-jade"
      : value === "PENDING"
        ? "border-amber-300/30 bg-amber-300/10 text-amber-100"
        : "border-red-400/30 bg-red-400/10 text-red-200";
  return (
    <span
      className={`inline-flex rounded border px-1.5 py-0.5 font-mono text-[11px] ${tone}`}
    >
      {value}
    </span>
  );
}

function ExperienceDrawer({
  detail,
  loading,
  open,
  onClose,
}: {
  detail: CorrectionExperienceDetail | null;
  loading: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useUiLanguage();
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[80]">
      <button
        type="button"
        aria-label={t("Đóng chi tiết", "Close detail")}
        onClick={onClose}
        className="studio-scrim absolute inset-0"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="experience-detail-title"
        className="studio-dialog-surface absolute inset-y-0 right-0 flex h-dvh w-[min(96vw,48rem)] flex-col border-l sm:rounded-l-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border p-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-primary">
              <BookOpen className="h-4 w-4" />
              {t("Bằng chứng riêng tư", "Private evidence")}
            </div>
            <h2
              id="experience-detail-title"
              className="mt-1 font-semibold text-foreground"
            >
              {t("Chi tiết yêu cầu sửa", "Correction request detail")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Đóng", "Close")}
            className="grid h-9 w-9 place-items-center rounded border border-border text-muted-foreground hover:bg-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {loading || !detail ? (
            <div className="animate-pulse space-y-3">
              <div className="h-24 rounded bg-card" />
              <div className="h-40 rounded bg-card" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid gap-2 sm:grid-cols-2">
                <Meta label={t("Dự án", "Project")} value={detail.projectId} />
                <Meta
                  label={t("Tác giả", "Author")}
                  value={detail.authorUserId}
                />
                <Meta
                  label={t("Nguồn", "Source")}
                  value={detail.sourceRef || "—"}
                />
                <Meta
                  label={t("Yêu cầu", "Request")}
                  value={detail.requestId}
                />
                <Meta
                  label={t("AI", "AI")}
                  value={`${detail.provider || "—"} · ${detail.model || "—"}`}
                />
                <Meta
                  label={t("Ghi nhận", "Capture")}
                  value={`${detail.captureStatus}${detail.failureCode ? ` · ${detail.failureCode}` : ""}`}
                />
              </div>
              <ContentBlock
                title={t("Prompt của tác giả", "Author prompt")}
                content={detail.authorPrompt}
              />
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("Phân tích của AI", "AI analysis")}
                </h3>
                {detail.analysis ? (
                  <div className="mt-2 rounded-lg border border-border/70 bg-card/70 p-4 text-sm">
                    <p className="leading-6 text-foreground/85">
                      {detail.analysis.summary}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {detail.analysis.issueTypes.map((issue) => (
                        <span
                          key={issue}
                          className="rounded border border-primary/25 bg-primary/5 px-2 py-1 text-xs text-primary"
                        >
                          {issue}
                        </span>
                      ))}
                    </div>
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
                      {detail.analysis.lessons.map((lesson) => (
                        <li key={lesson}>{lesson}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <EmptyValue />
                )}
              </section>
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("Các thay đổi đại diện", "Representative changes")}
                </h3>
                {detail.changeSet?.length ? (
                  <div className="mt-2 space-y-3">
                    {detail.changeSet.map((change, index) => (
                      <article
                        key={`${change.location}:${index}`}
                        className="rounded-lg border border-border/70 bg-card/70 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-foreground">
                            {change.type}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {change.location}
                          </span>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <Snippet
                            label={t("Trước", "Before")}
                            value={change.before}
                            tone="red"
                          />
                          <Snippet
                            label={t("Sau", "After")}
                            value={change.after}
                            tone="green"
                          />
                        </div>
                        <p className="mt-3 text-xs leading-5 text-muted-foreground">
                          {change.reason}
                        </p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyValue />
                )}
              </section>
              {detail.isTruncated ? (
                <div className="rounded-lg border border-amber-300/30 bg-amber-300/5 p-3 text-xs text-amber-100">
                  {t(
                    "Bản ghi đã được rút gọn theo giới hạn lưu trữ.",
                    "This record was truncated to storage limits.",
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/60 p-3">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-all font-mono text-xs text-foreground">
        {value}
      </dd>
    </div>
  );
}
function ContentBlock({ title, content }: { title: string; content: string }) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-border/70 bg-black/20 p-4 text-sm leading-6 text-foreground/85">
        {content || "—"}
      </pre>
    </section>
  );
}
function EmptyValue() {
  return (
    <div className="mt-2 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
      —
    </div>
  );
}
function Snippet({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "red" | "green";
}) {
  return (
    <div
      className={`rounded border p-3 ${tone === "red" ? "border-red-400/20 bg-red-400/5" : "border-jade/20 bg-jade/5"}`}
    >
      <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="whitespace-pre-wrap text-xs leading-5 text-foreground/80">
        {value || "—"}
      </div>
    </div>
  );
}
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
