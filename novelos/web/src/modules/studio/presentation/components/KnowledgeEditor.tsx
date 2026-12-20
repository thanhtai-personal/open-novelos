import { Bold, Code2, Eye, FilePlus2, FileUp, Heading1, Italic, List, Quote, RotateCcw, Save, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { KnowledgeKind } from "@/modules/studio/domain/knowledge.types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { useKnowledgeEditorController } from "@/modules/studio/presentation/hooks/useKnowledgeEditorController";
import { MarkdownFileViewer } from "@/modules/studio/presentation/components/file-viewers/MarkdownFileViewer";
import { TextFileViewer } from "@/modules/studio/presentation/components/file-viewers/TextFileViewer";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const KIND_LABELS: Record<KnowledgeKind, readonly [vietnamese: string, english: string]> = {
  character: ["Nhân vật", "Character"],
  timeline: ["Dòng thời gian", "Timeline"],
  worldbuilding: ["Xây dựng thế giới / Canon", "Worldbuilding / Canon"],
  style: ["Phong cách viết", "Writing style"],
  reference: ["Tài liệu tham khảo", "Reference"],
};

export function KnowledgeEditor({ studio, styleOnly = false }: { studio: StudioController; styleOnly?: boolean }) {
  const { t } = useUiLanguage();
  const editor = useKnowledgeEditorController(studio, styleOnly);
  const {
    path, setPath, content, setContent, kind, setKind, mode, changeMode,
    templates: visibleTemplates, proposal, lastRevisionId, lastRevisionPath,
    working, notice, fileRef, richRef, emitRichContent, richCommand,
    importKnowledgeFile, useTemplate, startBlank, save, rollback, dirty,
  } = editor;
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
          <InstructionView title={t("Luồng nhập tri thức", "Knowledge import flow")} tooltip={t("Nhập tệp chỉ tạo đề xuất; Canon và nguồn chỉ thay đổi sau khi tác giả lưu.", "Import only creates a proposal; Canon and source change only after the author saves.")} label={t("Xem luồng", "View flow")}>
            <p>{t("Nguồn / Markdown → phân loại và đề xuất → tác giả duyệt trong trình soạn thảo → ghi nguồn → đồng bộ bản chiếu. Nhập tệp không tự biến nội dung thành Canon.", "Source / Markdown → classify and propose → author reviews in the editor → write source → sync projection. Import never turns content into Canon automatically.")}</p>
          </InstructionView>
          <span className="text-xs text-muted-foreground">{t("Nhập tệp chỉ tạo đề xuất; lưu mới ghi vào nguồn.", "Import only creates a proposal; saving writes to source.")}</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={startBlank} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 transition-[background-color,border-color,color] duration-200 hover:bg-slate-800">
          <FilePlus2 className="h-3.5 w-3.5" /> {t("Tạo thủ công", "Create manually")}
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={working} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 transition-[background-color,border-color,color,opacity] duration-200 hover:bg-slate-800 disabled:opacity-40">
          <FileUp className="h-3.5 w-3.5" /> {t("Nhập tệp TXT / MD / DOCX", "Import TXT / MD / DOCX")}
        </button>
        <input ref={fileRef} type="file" accept=".txt,.md,.markdown,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importKnowledgeFile(file); }} />
      </div>
      {visibleTemplates.length ? (
        <details className="rounded-md border border-border/70 bg-background/30 p-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-foreground">
            {t("Mẫu tri thức", "Knowledge templates")} ({visibleTemplates.length})
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">
        {visibleTemplates.map((row) => (
          <button key={row.id} type="button" onClick={() => useTemplate(row)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 px-3 py-2 text-xs text-slate-500 transition-[background-color,border-color,color] duration-200 hover:border-emerald-300/20 hover:bg-emerald-300/6 hover:text-emerald-100">
            <Sparkles className="h-3.5 w-3.5" /> {t("Mẫu", "Template")} {row.label}
          </button>
        ))}
          </div>
        </details>
      ) : null}

      <AnimatedReveal show={Boolean(proposal)}>
        {proposal && (
          <div className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-xs leading-5 text-amber-100/80">
            <div className="font-medium text-amber-100">{t("Đề xuất nhập", "Import proposal")} · {t(...KIND_LABELS[proposal.kind])} · {t("độ tin cậy", "confidence")} {proposal.confidence}</div>
            <div className="mt-1">{t("Đường dẫn đề xuất", "Proposed path")}: <code>{proposal.proposedPath}</code></div>
            {proposal.headings.length > 0 && <div className="mt-1 text-amber-100/60">{t("Đề mục", "Headings")}: {proposal.headings.slice(0, 6).join(" · ")}</div>}
            {proposal.warnings.map((warning) => <div key={warning} className="mt-1">⚠ {warning}</div>)}
          </div>
        )}
      </AnimatedReveal>

      <InlineNotice show={Boolean(notice)}>{notice}</InlineNotice>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="grid gap-1 text-xs text-slate-500">
          {t("Đường dẫn nguồn", "Source path")}
          <input value={path} onChange={(event) => setPath(event.target.value)} placeholder="canon/.../ghi-chu.md" className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs text-slate-300 outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
        </label>
        <label className="grid gap-1 text-xs text-slate-500">
          {t("Loại tri thức", "Knowledge type")}
          <select value={kind} disabled={styleOnly} onChange={(event) => setKind(event.target.value as KnowledgeKind)} className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-300 outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50 disabled:opacity-60">
            {(Object.entries(KIND_LABELS) as Array<[KnowledgeKind, readonly [string, string]]>).map(([value, label]) => <option key={value} value={value}>{t(...label)}</option>)}
          </select>
        </label>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950/45">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <Tool icon={<Bold />} label={t("Đậm", "Bold")} disabled={mode !== "rich"} onClick={() => richCommand("bold")} />
            <Tool icon={<Italic />} label={t("Nghiêng", "Italic")} disabled={mode !== "rich"} onClick={() => richCommand("italic")} />
            <Tool icon={<Heading1 />} label={t("Tiêu đề", "Heading")} disabled={mode !== "rich"} onClick={() => richCommand("formatBlock", "H2")} />
            <Tool icon={<List />} label={t("Danh sách", "List")} disabled={mode !== "rich"} onClick={() => richCommand("insertUnorderedList")} />
            <Tool icon={<Quote />} label={t("Trích dẫn", "Quote")} disabled={mode !== "rich"} onClick={() => richCommand("formatBlock", "BLOCKQUOTE")} />
            <Tool icon={<Code2 />} label={t("Mã / thuật ngữ", "Code / terminology")} disabled={mode !== "rich"} onClick={() => richCommand("formatBlock", "PRE")} />
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            <div className="flex rounded-lg border border-slate-800 p-1 text-xs">
              <button type="button" onClick={() => changeMode("rich")} className={`rounded-md px-2.5 py-1.5 ${mode === "rich" ? "bg-emerald-300/10 text-emerald-100" : "text-slate-500"}`}>{t("Soạn trực tiếp", "Rich text")}</button>
              <button type="button" onClick={() => changeMode("source")} className={`rounded-md px-2.5 py-1.5 ${mode === "source" ? "bg-emerald-300/10 text-emerald-100" : "text-slate-500"}`}>{t("Nguồn Markdown", "Markdown source")}</button>
              <button type="button" onClick={() => changeMode("preview")} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 ${mode === "preview" ? "bg-emerald-300/10 text-emerald-100" : "text-slate-500"}`}><Eye className="h-3.5 w-3.5" /> {t("Đọc", "Read")}</button>
            </div>
            <span className={`text-[11px] ${dirty ? "text-amber-200/70" : "text-slate-600"}`}>{dirty ? t("Có thay đổi chưa lưu", "Unsaved changes") : t("Đã khớp nguồn", "Matches source")}</span>
          </div>
        </div>
        {mode === "rich" ? (
          <div
            ref={richRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={t("Trình soạn thảo tri thức", "Knowledge rich-text editor")}
            data-placeholder={t("Nhập tri thức…", "Enter knowledge…")}
            onInput={emitRichContent}
            spellCheck
            className="novelos-rich-editor min-h-[52dvh] w-full overflow-auto bg-transparent px-5 py-5 text-[14px] leading-7 text-slate-200 outline-none sm:px-6"
          />
        ) : mode === "source" ? (
          <TextFileViewer content={content} label={t("Nguồn Markdown sẽ được lưu", "Markdown source to be saved")} wrap />
        ) : (
          <div className="min-h-[52dvh] max-h-[68dvh] overflow-auto p-4">
            {content.trim() ? <MarkdownFileViewer content={content} /> : <div className="text-sm text-slate-600">{t("Chưa có nội dung để xem.", "No content to preview.")}</div>}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 bg-card/95 py-2 backdrop-blur">
        <button type="button" onClick={() => void save()} disabled={working || !dirty || !path.trim() || !content.trim()} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-[background-color,opacity] duration-200 hover:bg-emerald-400 disabled:opacity-40">
          <Save className="h-3.5 w-3.5" /> {working ? t("Đang xử lý...", "Working...") : t("Lưu", "Save")}
        </button>
        <button type="button" onClick={() => void rollback()} disabled={working || !lastRevisionId} aria-label={lastRevisionPath ? t(`Hoàn tác phiên bản của ${lastRevisionPath}`, `Undo revision of ${lastRevisionPath}`) : t("Chưa có phiên bản để hoàn tác", "No revision to undo")} className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/20 bg-amber-300/5 px-4 py-2.5 text-xs text-amber-100 transition-[background-color,border-color,opacity] duration-200 hover:bg-amber-300/10 disabled:opacity-35">
          <RotateCcw className="h-3.5 w-3.5" /> {t("Hoàn tác lần lưu", "Undo saved revision")}
        </button>
      </div>
    </div>
  );
}

function Tool({ icon, label, disabled, onClick }: { icon: ReactNode; label: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" aria-label={label} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick} className="grid h-8 min-w-8 place-items-center rounded-md px-2 text-slate-400 transition-[background-color,color,opacity] duration-200 hover:bg-emerald-300/8 hover:text-emerald-100 disabled:opacity-30">{icon}</button>;
}
