import { useState } from "react";
import { ArrowLeft, BookOpenText, FileText, Loader2 } from "lucide-react";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { humanBytes } from "@/modules/studio/presentation/utils/studio-formatters";
import { EmptyState, FilePreviewBlock, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useMobileDetailState } from "@/shared/presentation/hooks/useMobileDetailState";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

export function RawReviewTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const [mobileDetailOpen, setMobileDetailOpen] = useMobileDetailState();
  const [visibleCount, setVisibleCount] = useState(50);
  const { data, preview, busy, openFile, setTab } = studio;
  if (!data) return null;
  return (
    <div className="grid gap-4">
      <div className={mobileDetailOpen ? "hidden lg:block" : "block"}>
        <EditorialPageHeader compact eyebrow={t("Duyệt bản thảo · Nguồn gốc bản thô", "Review · Raw provenance")} title={t("Kho bản thô", "Raw drafts")} description={t("Đối chiếu đầu ra bất biến của AI/Codex trước khi tác giả chủ động dựng lại Bản nháp trong trình soạn thảo.", "Inspect immutable AI/Codex output before the author deliberately rebuilds a Draft in the Editor.")} />
      </div>
      <div className="grid gap-3 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)] xl:gap-4">
      <div className={mobileDetailOpen ? "hidden lg:block" : "block"}><Panel title={t("Kho bản thô · AI/Codex", "Raw storage · AI/Codex")} icon={<FileText className="h-4 w-4" />}>
        <div className="mb-3">
          <InstructionView title={t("Quy tắc kho bản thô", "Raw storage rules")} tooltip={t("Bản thô là đầu ra bất biến; muốn dùng thì đặt lại thành Bản nháp trong trình soạn thảo.", "Raw output is immutable; reset it to Draft in the Editor when you want to use it.")} label={t("Quy tắc Bản thô", "Raw rules")} tone="warning">
            <p>{t("Bản thô là đầu ra bất biến của AI/Codex và không được duyệt trực tiếp. Muốn dựng lại Bản nháp từ Bản thô, hãy mở trình soạn thảo và bấm “Đặt lại từ Bản thô” trên thanh công cụ.", "Raw is immutable AI/Codex output. Do not approve Raw directly. To rebuild Draft from Raw, open the Editor and use Reset Raw from the toolbar.")}</p>
          </InstructionView>
        </div>
        <div className="max-h-[34dvh] overflow-auto sm:max-h-[46vh] xl:max-h-[72vh]">
          {data.rawChapters.length ? <>{data.rawChapters.slice(0, visibleCount).map((row) => <button key={row.path} onClick={() => { setMobileDetailOpen(true); void openFile(row, "raw"); }} className={`mb-1 w-full border-b border-border px-3 py-3 text-left text-sm transition-[background-color,color] duration-200 ${preview?.path === row.path ? "border-l-2 border-l-jade bg-emerald-400/10 text-emerald-100" : "text-slate-400 hover:bg-slate-800"}`}><div className="truncate">{row.name}</div><div className="mt-1 text-[11px] text-slate-600">{humanBytes(row.size)}</div></button>)}{data.rawChapters.length > visibleCount ? <button type="button" onClick={() => setVisibleCount((count) => count + 50)} className="author-btn-secondary mt-3 w-full">{t("Hiện thêm", "Show more")}</button> : null}</> : <EmptyState title={t("Chưa có Bản thô", "No Raw output yet")} text={t("Khi AI viết chương, bản thô đầu tiên sẽ nằm ở đây để bạn đối chiếu.", "When AI writes a chapter, its first raw draft lands here for comparison.")} />}
        </div>
      </Panel></div>
      <div className={mobileDetailOpen ? "block" : "hidden lg:block"}>
        <button type="button" onClick={() => setMobileDetailOpen(false)} className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden"><ArrowLeft className="h-3.5 w-3.5" />{t("Quay lại kho Bản thô", "Back to Raw storage")}</button>
        <Panel title={t("Đối chiếu bản thô", "Compare raw draft")} icon={busy === "read" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpenText className="h-4 w-4" />}>
          {preview ? <div className="grid gap-4"><FilePreviewBlock preview={preview} /><button type="button" onClick={() => setTab("editor")} className="w-fit rounded-md border border-emerald-300/20 px-4 py-2 text-xs text-emerald-100 transition-[background-color,border-color,color] duration-200 hover:bg-emerald-300/10">{t("Mở trang viết chương", "Open chapter editor")}</button></div> : <p className="text-sm text-slate-500">{t("Bản thô không được đưa lên web và không thay thế Bản nháp cho đến khi tác giả chủ động đặt lại.", "Raw is never published and does not replace Draft until the author explicitly resets it.")}</p>}
        </Panel>
      </div>
      </div>
    </div>
  );
}
