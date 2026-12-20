import { AlertTriangle, CheckCircle2, FileWarning, RefreshCw, ShieldCheck } from "lucide-react";
import { useMemo } from "react";
import { useStructureHealthActions } from "@/modules/studio/presentation/hooks/useStructureHealthActions";
import type { StructureHealthRow } from "@/modules/studio/domain/studio.types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiNumber } from "@/shared/i18n/formatters";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

type Translate = (vi: string, en: string) => string;

function kindLabel(kind: string, t: Translate) {
  const labels = {
    "chapter-list": ["Danh sách chương", "Chapter list"],
    "chapter-detail": ["Chi tiết chương", "Chapter details"],
    "chapter-governance": ["Quy tắc danh sách chương", "Chapter-list governance"],
    "chapter-list-support": ["Nguồn hỗ trợ danh sách chương", "Chapter-list support"],
    outline: ["Dàn ý", "Outline"],
    canon: ["Canon", "Canon"],
    character: ["Nhân vật", "Character"],
    prose: ["Chính văn", "Prose"],
    "prose-guide": ["Hướng dẫn viết chính văn", "Prose guide"],
    publishing: ["Phát hành", "Publishing"],
    governance: ["Quy tắc", "Governance"],
  } satisfies Record<string, readonly [string, string]>;
  const pair = labels[kind as keyof typeof labels];
  return pair ? t(pair[0], pair[1]) : kind;
}

function statusMeta(status: string, t: Translate) {
  if (status === "quarantined") return { label: t("Bản chiếu đã bị cách ly", "Projection quarantined"), className: "border-red-400/20 bg-red-400/10 text-red-200", Icon: FileWarning };
  if (status === "partial") return { label: t("Đọc được một phần", "Partially readable"), className: "border-amber-400/20 bg-amber-400/10 text-amber-200", Icon: AlertTriangle };
  return { label: t("Đọc được", "Readable"), className: "border-emerald-400/20 bg-emerald-400/10 text-emerald-200", Icon: CheckCircle2 };
}

export function StructureHealthTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const health = studio.data!.structureHealth;
  const actions = useStructureHealthActions(studio.data!.project.id, studio.reload);
  const filter = actions.filter;
  const setFilter = actions.setFilter;
  const doctorBusy = actions.doctorBusy;
  const doctorReport = actions.doctorReport;
  const doctorError = actions.doctorError;
  const rebaseBusy = actions.rebaseBusy;
  async function rebaseNarrative() {
    if (!confirm(t("Xác nhận canon/nguồn hiện hành mới vẫn khớp với phần chính văn đã chốt? Thao tác này không sửa chính văn.", "Confirm that the new current canon/source still matches the settled prose? This does not modify prose."))) return;
    await actions.approveRebase("author-approved-from-story-doctor");
    await actions.runDoctor(false);
  }
  const rows = useMemo(() => health.rows.filter((row) => filter === "all" ? true : filter === "quarantined" ? row.status === "quarantined" : row.status !== "healthy"), [filter, health.rows]);
  const doctorFindings = Array.isArray(doctorReport?.findings) ? doctorReport!.findings as Array<Record<string, unknown>> : [];
  const hasNarrativeStale = doctorFindings.some((row) => ["NARRATIVE_STATE_STALE","NARRATIVE_VERSION_MISMATCH"].includes(String(row.code ?? "")));

  return <div className="grid gap-4">
    <EditorialPageHeader
      eyebrow={t("Chất lượng · Kiểm soát nguồn", "Quality · Source gate")}
      title={t("Sức khỏe cấu trúc nguồn", "Source structure health")}
      description={t("Đối chiếu nguồn hiện hành với chỉ mục, danh sách chương và trạng thái truyện mà không thay đổi chính văn.", "Compare the current source with the index, chapter list, and narrative state without changing prose.")}
      actions={
        <>
          <InstructionView title={t("Cách đọc bước kiểm tra sức khỏe", "How to read the health gate")} tooltip={t("Cách ly chỉ loại tệp khỏi bản chiếu; nguồn gốc vẫn được giữ nguyên.", "Quarantine only excludes a file from projection; the original source remains intact.")} tone="info">
            <p>{t("NovelOS phân loại tệp không đọc được thay vì âm thầm bỏ qua. “Cách ly” chỉ loại tệp khỏi bản chiếu có cấu trúc; nguồn gốc vẫn nguyên vẹn để Codex hoặc tác giả sửa.", "NovelOS classifies unreadable files instead of silently skipping them. “Quarantine” only excludes them from structured projection; the original source remains available for Codex or the author to fix.")}</p>
          </InstructionView>
        <button type="button" onClick={() => void actions.runDoctor(false)} disabled={doctorBusy || studio.busy !== null} className="inline-flex items-center gap-2 rounded-md border border-indigo-400/20 bg-indigo-400/5 px-4 py-2.5 text-sm text-indigo-100 transition-[background-color,border-color,opacity] duration-200 hover:bg-indigo-400/10 disabled:opacity-40"><ShieldCheck className="h-4 w-4" /> {doctorBusy ? t("Đang chẩn đoán…", "Diagnosing…") : "Doctor"}</button>
        <button type="button" onClick={() => void studio.sync()} disabled={studio.busy !== null || doctorBusy} className="inline-flex items-center gap-2 rounded-md border border-emerald-400/20 bg-emerald-400/5 px-4 py-2.5 text-sm text-emerald-100 transition-[background-color,border-color,opacity] duration-200 hover:bg-emerald-400/10 disabled:opacity-40"><RefreshCw className={`h-4 w-4 ${studio.busy === "sync" ? "animate-spin" : ""}`} /> {t("Kiểm tra lại", "Run health check")}</button>
        </>
      }
    />

    {doctorError && <div className="border-y border-red-400/20 bg-red-400/5 p-4 text-sm text-red-200">{doctorError}</div>}
    {doctorReport && <section className={`border-y p-4 ${doctorReport.status === "healthy" ? "border-emerald-400/20 bg-emerald-400/5" : doctorReport.status === "warning" ? "border-amber-400/20 bg-amber-400/5" : "border-red-400/20 bg-red-400/5"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="text-sm font-semibold text-slate-200">{t("Bác sĩ cấu trúc", "Story Doctor")} · {String(doctorReport.status ?? "unknown")}</div><div className="mt-1 text-xs text-slate-500">{t("Kiểm tra tính đồng bộ từ nguồn → chỉ mục → sổ chương → trạng thái truyện → tác vụ đang chạy → giao dịch.", "Checks convergence across source → index → chapter registry → narrative state → active task → transaction.")}</div></div>
        {doctorReport.status !== "healthy" && <button type="button" onClick={() => void actions.runDoctor(true)} disabled={doctorBusy} className="rounded-md border border-amber-300/20 px-3 py-2 text-xs font-medium text-amber-100 disabled:opacity-40">{t("Đồng bộ lại và sửa bản chiếu an toàn", "Resync + safely repair projections")}</button>}
        {hasNarrativeStale && <button type="button" onClick={() => void rebaseNarrative()} disabled={doctorBusy || rebaseBusy} className="rounded-md border border-indigo-300/20 bg-indigo-300/5 px-3 py-2 text-xs font-medium text-indigo-100 disabled:opacity-40">{rebaseBusy ? t("Đang đặt lại mốc…", "Rebasing…") : t("Tác giả xác nhận đặt lại mốc truyện", "Author confirms narrative rebase")}</button>}
      </div>
      {Array.isArray(doctorReport.findings) && doctorReport.findings.length > 0 ? <ul className="mt-3 grid gap-2 text-xs leading-5 text-slate-400">{doctorReport.findings.map((finding, index) => {
        const row = finding as Record<string, unknown>;
        return <li key={`${String(row.code)}-${index}`}><b className="text-slate-300">{String(row.severity ?? "")} · {String(row.code ?? "")}</b> — {String(row.message ?? "")}</li>;
      })}</ul> : <div className="mt-3 text-xs text-emerald-200">{t("Mọi thứ đang khớp với nguồn hiện hành.", "Everything matches the current source.")}</div>}
    </section>}

    <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
      <Metric label={t("Tệp nguồn", "Source files")} value={health.counts.files} />
      <Metric label={t("Đọc được", "Readable")} value={health.counts.healthy} tone="ok" />
      <Metric label={t("Một phần", "Partial")} value={health.counts.partial} tone={health.counts.partial ? "warn" : "ok"} />
      <Metric label={t("Cách ly", "Quarantined")} value={health.counts.quarantined} tone={health.counts.quarantined ? "error" : "ok"} />
      <Metric label={t("Thẻ chương", "Chapter cards")} value={health.counts.chapterCards} />
      <Metric label={t("Trùng chương", "Duplicate chapters")} value={health.counts.duplicateChapters} tone={health.counts.duplicateChapters ? "warn" : "ok"} />
      <Metric label={t("Liên kết hỏng", "Broken links")} value={health.counts.brokenReferences} tone={health.counts.brokenReferences ? "warn" : "ok"} />
    </section>

    <div className="flex flex-wrap gap-5 border-b border-border/70">
      {([['attention', t('Cần xử lý', 'Needs attention')],['quarantined', t('Cách ly', 'Quarantined')],['all', t('Tất cả', 'All')]] as const).map(([key,label]) => <button type="button" key={key} onClick={() => setFilter(key)} className={`border-b-2 px-1 py-2 text-xs transition-colors ${filter === key ? "border-jade text-jade" : "border-transparent text-slate-500 hover:text-slate-300"}`}>{label}</button>)}
    </div>

    {rows.length === 0 ? <div className="border-y border-emerald-400/15 bg-emerald-400/5 p-6 text-sm text-emerald-100">{t("Không có tệp nào cần xử lý trong bộ lọc này.", "No files need attention under this filter.")}</div> : <section>
      {rows.map((row) => <HealthRow key={row.path} row={row} onOpen={() => void studio.openFile({ path: row.path }, "source")} />)}
    </section>}

    {(health.duplicateChapters.length > 0 || health.brokenReferences.length > 0) && <details className="border-y border-border/70 p-4">
      <summary className="cursor-pointer text-sm font-medium text-slate-300">{t("Chẩn đoán bản chiếu", "Projection diagnostics")}</summary>
      <pre className="mt-3 max-h-[26rem] overflow-auto whitespace-pre-wrap border-l border-border bg-slate-950/45 p-3 text-xs leading-5 text-slate-500">{JSON.stringify({ duplicateChapters: health.duplicateChapters, brokenReferences: health.brokenReferences }, null, 2)}</pre>
    </details>}
  </div>;
}

function HealthRow({ row, onOpen }: { row: StructureHealthRow; onOpen: () => void }) {
  const { t } = useUiLanguage();
  const meta = statusMeta(row.status, t);
  return <article className="border-b border-slate-800 p-4 transition-colors first:border-t hover:bg-slate-900/30">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><span className="truncate font-medium text-slate-200">{row.path}</span><span className="text-[11px] uppercase tracking-wider text-slate-500">{kindLabel(row.kind, t)}</span></div>
        {row.parsedChapterCards > 0 && <div className="mt-1 text-xs text-slate-600">{t("Đã đọc", "Parsed")} {row.parsedChapterCards} {t("thẻ chương", "chapter cards")}.</div>}
      </div>
      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${meta.className}`}><meta.Icon className="h-3.5 w-3.5" /> {meta.label}</span>
    </div>
    {[...row.issues, ...row.warnings].length > 0 && <ul className="mt-3 grid gap-1 text-xs leading-5 text-slate-400">{[...row.issues, ...row.warnings].map((item) => <li key={item}>• {item}</li>)}</ul>}
    <button type="button" onClick={onOpen} className="mt-3 text-xs font-medium text-emerald-300 hover:text-emerald-200">{t("Mở nguồn để sửa", "Open source to fix")} →</button>
  </article>;
}

function Metric({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "neutral" | "ok" | "warn" | "error" }) {
  const { language } = useUiLanguage();
  const valueClass = tone === "ok" ? "text-emerald-300" : tone === "warn" ? "text-amber-300" : tone === "error" ? "text-red-300" : "text-slate-100";
  return <div className="border-l border-slate-800 px-3 py-2 first:border-l-0"><div className={`text-xl font-semibold ${valueClass}`}>{formatUiNumber(value, language)}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-slate-600 sm:text-xs">{label}</div></div>;
}
