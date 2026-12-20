import { Activity, ArrowLeft, FileSearch, Loader2, ScanSearch, WandSparkles } from "lucide-react";
import type { StudioRow } from "@/modules/studio/domain/studio.view-types";
import { useAuditRuntime } from "@/modules/studio/presentation/hooks/useAuditRuntime";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { textOf } from "@/modules/studio/presentation/utils/studio-formatters";
import { ArtifactList, EmptyState, FilePreviewBlock, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { useMobileDetailState } from "@/shared/presentation/hooks/useMobileDetailState";

function FindingList({ rows }: { rows: StudioRow[] }) {
  const { t } = useUiLanguage();
  if (!rows.length) return <EmptyState title={t("Không phát hiện vấn đề", "No issues found")} text={t("Chưa có vấn đề từ kiểm tra tất định.", "The deterministic checks found no issues.")} />;
  return (
    <div className="max-h-[72vh] overflow-auto border-t border-border/70">
      {rows.map((row, index) => (
        <div key={textOf(row, "id") || `finding-${index}`} className="border-b border-border/70 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium text-slate-200">{textOf(row, "claim", "category") || t("Vấn đề", "Issue")}</div>
            <span className="author-chip">{localizeUiEnum(textOf(row, "severity") || "note", t)}</span>
          </div>
          <div className="mt-2 text-xs leading-5 text-slate-500">{textOf(row, "conflict", "file")}</div>
        </div>
      ))}
    </div>
  );
}

export function AuditTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const [mobileDetailOpen, setMobileDetailOpen] = useMobileDetailState();
  const { data, preview, openFile } = studio;
  const runtime = useAuditRuntime(data?.project.id ?? "");
  if (!data) return null;
  const runtimeCounts = runtime.report?.counts && typeof runtime.report.counts === "object" && !Array.isArray(runtime.report.counts)
    ? runtime.report.counts as Record<string, unknown>
    : null;
  const runtimeFindings = Array.isArray(runtime.report?.findings)
    ? runtime.report.findings as StudioRow[]
    : [];

  return (
    <div className="grid gap-4">
      <section className="border-b border-border pb-5 pt-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="editorial-kicker">{t("Chất lượng · Kiểm tra", "Quality · Audit")}</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em] text-foreground">{t("Kiểm tra đa chương và phong cách", "Multi-chapter & style audit")}</h2>
            <div className="mt-1 text-xs leading-5 text-slate-500">{t("Kiểm tra mạch truyện đọc thẻ chương hiện hành; kiểm tra phong cách đọc chính văn trong bản nháp và dựng dấu vân tay để phát hiện câu, cụm từ lặp lại cùng các điểm bất thường.", "Continuity audit reads current chapter cards; Style audit reads Draft prose and builds a fingerprint to detect repeated sentences, phrases, and outliers.")}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void runtime.run("semantic")} disabled={Boolean(runtime.busy)} className="inline-flex items-center gap-2 rounded-md border border-indigo-400/20 bg-indigo-400/5 px-3 py-2 text-xs font-semibold text-indigo-100 disabled:opacity-40">
              {runtime.busy === "semantic" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanSearch className="h-3.5 w-3.5" />} {t("Kiểm tra mạch truyện (tốn điểm AI)", "Continuity check (uses AI credits)")}
            </button>
            <button type="button" onClick={() => void runtime.run("style")} disabled={Boolean(runtime.busy)} className="inline-flex items-center gap-2 rounded-md border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40">
              {runtime.busy === "style" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <WandSparkles className="h-3.5 w-3.5" />} {t("Kiểm tra phong cách lặp (tốn điểm AI)", "Style repetition check (uses AI credits)")}
            </button>
          </div>
        </div>
        {runtime.error && <div className="mt-3 rounded-md border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-200">{runtime.error}</div>}
        {runtime.report && (
          <div className="mt-4 border-y border-border/70 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>{String(runtime.report.chapterCount ?? 0)} {t("chương", "chapters")}</span>
              {runtimeCounts && <>
                <span>· {t("nghiêm trọng", "critical")} {String(runtimeCounts.critical ?? 0)}</span>
                <span>· {t("cảnh báo", "warning")} {String(runtimeCounts.warnings ?? 0)}</span>
                <span>· {t("thông tin", "info")} {String(runtimeCounts.info ?? 0)}</span>
              </>}
            </div>
            {runtimeFindings.length > 0
              ? <div className="mt-3 max-h-56 overflow-auto border-t border-border/70">{runtimeFindings.slice(0, 80).map((row, index) => (
                  <div key={`${String(row.code)}-${index}`} className="border-b border-border/70 py-2 text-xs leading-5 text-slate-400">
                    <b className="text-slate-200">{localizeUiEnum(String(row.severity ?? ""), t)}</b> — {String(row.message ?? "")}
                  </div>
                ))}</div>
              : <div className="mt-2 text-xs text-emerald-200">{t("Không phát hiện vấn đề trong lượt vừa chạy.", "No findings in the latest pass.")}</div>}
          </div>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className={mobileDetailOpen ? "hidden lg:block" : "block"}>
          <Panel title={`${t("Hồ sơ kiểm tra", "Audit reports")} (${data.artifacts.audits.length})`} icon={<Activity className="h-4 w-4" />}>
            <ArtifactList files={data.artifacts.audits} active={preview?.path ?? null} onOpen={(row) => {
              setMobileDetailOpen(true);
              void openFile(row, "audits");
            }} />
          </Panel>
        </div>
        <div className={mobileDetailOpen ? "block" : "hidden lg:block"}>
          <button type="button" onClick={() => setMobileDetailOpen(false)} className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground lg:hidden">
            <ArrowLeft className="h-3.5 w-3.5" /> {t("Quay lại hồ sơ", "Back to reports")}
          </button>
          <Panel title={`${t("Vấn đề phát hiện", "Findings")} (${data.inspector.findings.length})`} icon={<FileSearch className="h-4 w-4" />}>
            {preview ? <FilePreviewBlock preview={preview} /> : <FindingList rows={data.inspector.findings} />}
          </Panel>
        </div>
      </div>
    </div>
  );
}
