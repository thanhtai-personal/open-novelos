import { CheckCircle2, FileClock, FileText, Radio, Send, X } from "lucide-react";
import { useChapterVersionsDrawer } from "@/modules/authoring/presentation/hooks/useChapterVersionsDrawer";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { formatUiDate } from "@/shared/i18n/formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { LoadingView } from "@/shared/presentation/LoadingView";

function sizeLabel(bytes: number) { return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`; }

export function ChapterVersionsDrawer({ projectId, remoteProjectId, chapter, open, onClose, onReadyCreated }: {
  projectId: string;
  remoteProjectId?: string | null;
  chapter: number;
  open: boolean;
  onClose: () => void;
  onReadyCreated: () => Promise<void> | void;
}) {
  const { language, t } = useUiLanguage();
  const versions = useChapterVersionsDrawer({ projectId, remoteProjectId, chapter, open, onReadyCreated });
  const { data, busy, notice, presence } = versions;
  if (!presence.mounted) return null;



  return <div className="fixed inset-0 z-[80]" aria-hidden={!presence.visible}>
    <button type="button" aria-label={t("Đóng quản lý phiên bản", "Close version manager")} onClick={onClose} data-visible={presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/65" />
    <aside data-visible={presence.visible} className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex w-[min(94vw,30rem)] flex-col border-l border-emerald-300/15">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <div><div className="text-[11px] uppercase tracking-[.2em] text-emerald-300/60">{t("Quản lý nội dung", "Content management")}</div><h3 className="mt-1 font-semibold text-slate-100">{t(`Chương ${chapter} · Bản thô / Bản nháp / Sẵn sàng / Đang dùng`, `Chapter ${chapter} · Raw / Draft / Ready / Active`)}</h3></div>
        <ActionButton size="sm" variant="ghost" onClick={onClose} aria-label={t("Đóng", "Close")} className="w-9 px-0" icon={<X className="h-4 w-4" />}><span className="sr-only">{t("Đóng", "Close")}</span></ActionButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <p role="note" className="mb-4 rounded-md border border-border bg-background/50 p-3 text-xs leading-5 text-muted-foreground">{t("Lưu bản nháp chỉ sửa nội dung. Tạo bản Sẵn sàng chỉ chụp một phiên bản có thể đăng. Chỉ Đặt làm bản đang dùng mới đưa phiên bản lên trang đọc.", "Save draft changes working content. Create Ready saves a publishable snapshot. Only Set as active publishes it to readers.")}</p>
        {versions.query.isLoading && !data ? <LoadingView size={96} className="min-h-[50vh]" message={t("Đang tải phiên bản chương…", "Loading chapter versions…")} /> : <div className="grid gap-5">
          <section className={`rounded-lg border p-3 ${data?.activeReadyPath ? "border-emerald-300/25 bg-emerald-300/7" : "border-amber-300/15 bg-amber-300/5"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-[.16em] text-emerald-300/60">{t("Bản chương đang dùng · bản đang đăng", "Active chapter · published version")}</div>
                {data?.activeReadyPath ? <>
                  <div className="mt-1 text-xs font-semibold text-emerald-100">{data.ready.find((row) => row.active)?.name ?? `Chương ${chapter}`}</div>
                  <div className="mt-1 break-all text-[11px] text-slate-500">{data.activeWebPath ?? data.activeReadyPath}</div>
                </> : <div className="mt-1 text-xs text-amber-100/80">{t("Chưa chọn bản sẵn sàng nào làm bản đang dùng. Trang đọc chưa có bản đăng cho chương này.", "No Ready version is active. The reader has no published version of this chapter.")}</div>}
              </div>
              <Radio className={`h-4 w-4 shrink-0 ${data?.activeReadyPath ? "text-emerald-300" : "text-amber-200/60"}`} />
            </div>
            <p className="mt-2 text-[11px] leading-4 text-slate-500">{t("Mục “Sẵn sàng để đọc” chứa các bản lưu có thể đăng. Mỗi chương chỉ có một bản đang dùng; đó là bản được đưa lên trang đọc.", "Ready for read contains publishable snapshots. Each chapter has one active version, which is sent to the reader.")}</p>
          </section>

          <section className="rounded-lg border border-slate-800 bg-slate-950/45 p-3">
            <div className="flex items-center justify-between gap-3"><div><div className="text-xs font-semibold text-slate-200">{t("Bản nháp đang chỉnh", "Current draft")}</div><div className="mt-1 break-all text-[11px] text-slate-600">{data?.draftPath ?? t("Chưa có", "None")}</div></div><FileText className="h-4 w-4 text-amber-200/60" /></div>
            <div className="mt-3 flex flex-wrap gap-2">
              <ActionButton size="sm" variant="success" onClick={() => void versions.publishReady()} disabled={busy !== null || !data?.draftPath} loading={busy === "ready"} icon={<Send className="h-3.5 w-3.5" />}>{t("Tạo bản sẵn sàng để đọc", "Create Ready for read")}</ActionButton>
            </div>
            <p className="mt-2 text-[11px] leading-4 text-slate-600">{t("Thao tác khôi phục bản thô nằm trực tiếp trên thanh Soạn thảo để tiện sử dụng, không nằm trong cửa sổ phiên bản này.", "Reset Raw is available directly on the Authoring toolbar for quick access, not in this version drawer.")}</p>
          </section>

          <section><div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300"><FileClock className="h-3.5 w-3.5" /> {t("Bản thô do AI/Codex tạo", "Raw versions created by AI/Codex")} ({data?.raw.length ?? 0})</div>
            <div className="grid gap-2">{data?.raw.map((row) => <div key={row.path} className="rounded-lg border border-slate-800 bg-slate-950/35 px-3 py-2.5"><div className="truncate text-xs text-slate-300">{row.name}</div><div className="mt-1 text-[11px] text-slate-600">{row.segment ? `${t("phần", "segment")} ${String(row.segment).padStart(2, "0")} · ` : ""}{sizeLabel(row.size)} · {formatUiDate(row.modifiedAt, language)}</div></div>)}{!data?.raw.length && <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-600">{t("Chưa có bản thô. Chương do AI/Codex viết phải được lưu vào manuscript/raw theo quy ước.", "No Raw version yet. Chapters written by AI/Codex must be saved to manuscript/raw by contract.")}</div>}</div>
          </section>

          <section><div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-300"><CheckCircle2 className="h-3.5 w-3.5" /> {t("Sẵn sàng để đọc · các bản có thể đăng", "Ready for read · publishable versions")} ({data?.ready.length ?? 0})</div><div className="mb-2 text-[11px] leading-4 text-slate-600">{t("Tạo bản sẵn sàng không đồng nghĩa với đăng. Hãy chọn một bản bên dưới làm bản đang dùng để đưa lên trang đọc.", "Creating a Ready version does not publish it. Select one below as the active chapter to send it to the reader.")}</div>
            <div className="grid gap-2">{data?.ready.map((row) => <div key={row.path} className={`rounded-lg border p-3 ${row.active ? "border-emerald-300/25 bg-emerald-300/7" : "border-slate-800 bg-slate-950/35"}`}>
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="truncate text-xs text-slate-200">{row.name}</div><div className="mt-1 text-[11px] text-slate-600">v{String(row.version ?? 0).padStart(3, "0")} · {sizeLabel(row.size)} · {formatUiDate(row.modifiedAt, language)}</div></div>{row.active && <span className="shrink-0 rounded-full border border-emerald-300/20 bg-emerald-300/8 px-2 py-1 text-[10px] uppercase tracking-wider text-emerald-200">{t("Đang đăng", "Published")}</span>}</div>
              {!row.active && <ActionButton size="sm" variant="secondary" className="mt-2" onClick={() => { if (window.confirm(t("Đưa bản này thành phiên bản đang đăng của chương? Phiên bản hiện thấy trên trang đọc sẽ được thay thế.", "Publish this as the active chapter version? It replaces the version currently visible to readers."))) void versions.activate(row.path); }} disabled={busy !== null} icon={<Radio className="h-3 w-3" />}>{t("Đặt làm bản chương đang dùng", "Set as active chapter")}</ActionButton>}
            </div>)}{!data?.ready.length && <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-600">{t("Chưa có bản sẵn sàng để đọc. Bản nháp chỉ trở thành bản đọc được khi tác giả chọn “Tạo bản sẵn sàng để đọc”.", "No Ready for read version yet. A draft becomes readable only after the author chooses “Create Ready for read”.")}</div>}</div>
          </section>
        </div>}
        <InlineNotice show={Boolean(notice)} visibleClassName="mt-4">{notice}</InlineNotice>
      </div>
    </aside>
  </div>;
}
