import {
  Bold,
  Code2,
  Eye,
  FileUp,
  Heading1,
  Italic,
  List,
  Quote,
  Save,
  Settings2,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { MarkdownFileViewer } from "@/modules/studio/presentation/components/file-viewers/MarkdownFileViewer";
import { TextFileViewer } from "@/modules/studio/presentation/components/file-viewers/TextFileViewer";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { ActionButton } from "@/shared/presentation/ActionButton";
import type { EditorSelection } from "@/modules/authoring/presentation/editor.types";
import { useAuthorChapterEditor } from "@/modules/authoring/presentation/hooks/useAuthorChapterEditor";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export type { EditorSelection } from "@/modules/authoring/presentation/editor.types";

export function AuthorChapterEditor({
  value,
  chapterNumber,
  chapterTitle,
  chapterMeta,
  checkpoint,
  onChange,
  onSelectionChange,
  onSave,
  saving,
  saved,
  disabled = false,
  focusMode = false,
  fullWidth = false,
  extraInfo,
  mobileBottomBar = false,
}: {
  value: string;
  chapterNumber: number;
  chapterTitle: string;
  chapterMeta?: string;
  checkpoint?: string;
  onChange: (value: string) => void;
  onSelectionChange: (selection: EditorSelection) => void;
  onSave: () => void;
  saving: boolean;
  saved: boolean;
  disabled?: boolean;
  focusMode?: boolean;
  fullWidth?: boolean;
  /** Secondary chapter actions rendered inside the "Thông tin chương" drawer. */
  extraInfo?: ReactNode;
  /** Parent renders a fixed mobile bottom bar (Trước | Chọn chương | Sau | Lưu). */
  mobileBottomBar?: boolean;
}) {
  const { t } = useUiLanguage();
  const editor = useAuthorChapterEditor({ value, onChange, onSelectionChange });
  // Secondary chapter info (meta + author checkpoint) lives in a drawer so
  // the manuscript text is the first thing on the screen, even on mobile.
  const [infoOpen, setInfoOpen] = useState(false);
  useEffect(() => {
    if (!infoOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setInfoOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [infoOpen]);

  return (
    <section
      className={`editor-manuscript-surface editor-manuscript-column min-w-0 ${focusMode ? "min-h-screen" : "rounded-2xl border border-border shadow-[var(--shadow-panel)]"}`}
    >
      <div
        className={`mx-auto w-full px-4 sm:px-8 ${fullWidth ? "max-w-none lg:px-8" : "max-w-3xl lg:px-12"} ${focusMode ? "pt-3 sm:pt-10" : "pt-3 sm:pt-5"}`}
      >
        <header className="mb-2 flex items-start gap-2">
          <h2 title={chapterTitle} className="line-clamp-2 min-w-0 flex-1 break-words text-base font-semibold leading-snug tracking-[-.015em] text-foreground sm:text-xl">
            {chapterNumber > 0 ? (
              <>
                {t("Chương", "Chapter")} {chapterNumber}:{" "}
              </>
            ) : null}
            {chapterTitle}
          </h2>
          <span
            role="status"
            aria-label={saving ? t("Đang lưu…", "Saving…") : saved ? t("Đã lưu", "Saved") : t("Chưa lưu", "Unsaved")}
            className={`shrink-0 text-[11px] font-medium ${saved ? "text-success" : "text-amber-ink"}`}
          >
            ●<span className="hidden sm:inline"> {saving ? t("Đang lưu…", "Saving…") : saved ? t("Đã lưu", "Saved") : t("Chưa lưu", "Unsaved")}</span>
          </span>
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            aria-haspopup="dialog"
            aria-label={t("Thông tin chương", "Chapter info")}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-secondary px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-3"
          >
            <Settings2 className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{t("Thông tin chương", "Chapter info")}</span>
          </button>
        </header>


        <InlineNotice
          show={Boolean(editor.importNotice)}
          visibleClassName=""
          className="mb-4 rounded-none border-x-0 px-0 py-2 text-muted-foreground"
        >
          {editor.importNotice}
        </InlineNotice>

        {editor.mode === "rich" ? (
          <div
            ref={editor.richRef}
            contentEditable={!disabled}
            aria-disabled={disabled}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={t(
              "Trình soạn thảo rich text chương",
              "Chapter rich-text editor",
            )}
            data-placeholder={t("Tiếp tục gõ chữ…", "Continue writing…")}
            onInput={editor.emitRichValue}
            onMouseUp={editor.updateRichSelection}
            onKeyUp={editor.updateRichSelection}
            onFocus={editor.updateRichSelection}
            className={`novelos-rich-editor w-full bg-transparent font-serif text-foreground outline-none ${focusMode ? "min-h-[78dvh] pb-40 text-[19px] leading-[1.95] md:pb-28" : "min-h-[66dvh] pb-40 text-[18px] leading-[1.9] md:pb-20"} ${disabled ? "opacity-70" : ""}`}
          />
        ) : editor.mode === "source" ? (
          <TextFileViewer
            content={value}
            label={t(
              "Markdown nguồn sẽ được lưu",
              "Markdown source to be saved",
            )}
            wrap
          />
        ) : (
          <div className="min-h-[66dvh] font-serif text-[18px] leading-[1.9]">
            <MarkdownFileViewer content={value} />
          </div>
        )}

        <footer
          className={`sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] z-10 ${mobileBottomBar ? "hidden" : "flex"} items-center justify-between gap-3 rounded-xl border border-border bg-popover/95 px-3 py-2 text-xs text-muted-foreground shadow-[var(--shadow-panel)] backdrop-blur md:bottom-3 ${focusMode ? "mb-16" : "mb-6"}`}
        >
          <span className={`inline-flex items-center gap-1.5 font-medium ${saved ? "text-success" : "text-amber-ink"}`}>
            {saving
              ? t("Đang lưu…", "Saving…")
              : saved
                ? `● ${t("Đã lưu", "Saved")}`
                : `● ${t("Có thay đổi chưa lưu", "Unsaved changes")}`}
          </span>
          <button
            type="button"
            onClick={onSave}
            disabled={disabled || saving || saved}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary/70 bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:border-border disabled:bg-secondary disabled:text-muted-foreground"
          >
            <Save className="h-3.5 w-3.5" />
            {t("Lưu", "Save")}
          </button>
        </footer>
      </div>
      {infoOpen ? (
        <div className="fixed inset-0 z-[90]">
          <button
            type="button"
            aria-label={t("Đóng thông tin chương", "Close chapter info")}
            onClick={() => setInfoOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t("Thông tin chương", "Chapter info")}
            className="xianxia-sidebar absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-t-xl border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:w-[min(92vw,24rem)] sm:rounded-none sm:border-l sm:border-t-0"
          >
            <header className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-semibold text-foreground">
                {t("Thông tin chương", "Chapter info")}
              </h3>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label={t("Đóng", "Close")}
                className="grid h-11 w-11 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="grid gap-4 text-sm">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">
                  {t("Chương đang viết", "Chapter in progress")}
                </div>
                <p className="mt-1 font-medium text-foreground">
                  {chapterNumber > 0 ? `${t("Chương", "Chapter")} ${chapterNumber}: ` : ""}
                  {chapterTitle}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {chapterMeta ||
                    t("Bản thảo tác giả · Cục bộ", "Author manuscript · Local")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {saving
                    ? t("Đang lưu…", "Saving…")
                    : saved
                      ? t("Đã lưu", "Saved")
                      : t("Có thay đổi chưa lưu", "Unsaved changes")}
                </p>
              </div>
              {checkpoint ? (
                <div className="rounded-xl border border-indigo-ink/25 bg-indigo-ink/8 px-3 py-2.5">
                  <div className="text-[11px] font-semibold text-indigo-ink">
                    {t("Mốc tác giả", "Author checkpoint")}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {checkpoint}
                  </p>
                </div>
              ) : null}
          {!focusMode ? (
            <details className="group mb-2 rounded-xl border border-border bg-secondary/50 px-3 py-0.5">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                <span className="flex items-center gap-2">
                  <Settings2 className="h-3.5 w-3.5" />
                  {t(
                    "Định dạng & chế độ bản thảo",
                    "Formatting & manuscript mode",
                  )}
                </span>
                <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px]">
                  {editor.mode === "rich"
                    ? t("Soạn trực tiếp", "Rich text")
                    : editor.mode === "source"
                      ? "Markdown"
                      : t("Đọc thử", "Preview")}
                </span>
              </summary>
              <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 border-t border-border pt-3">
                <div className="flex shrink-0 gap-0.5 rounded-lg border border-border bg-card p-0.5">
                  <Tool
                    icon={<Bold />}
                    label={t("Đậm", "Bold")}
                    disabled={disabled || editor.mode !== "rich"}
                    onClick={() => editor.richCommand("bold")}
                  />
                  <Tool
                    icon={<Italic />}
                    label={t("Nghiêng", "Italic")}
                    disabled={disabled || editor.mode !== "rich"}
                    onClick={() => editor.richCommand("italic")}
                  />
                  <Tool
                    icon={<Heading1 />}
                    label={t("Tiêu đề", "Heading")}
                    disabled={disabled || editor.mode !== "rich"}
                    onClick={() => editor.richCommand("formatBlock", "H2")}
                  />
                  <Tool
                    icon={<List />}
                    label={t("Danh sách", "List")}
                    disabled={disabled || editor.mode !== "rich"}
                    onClick={() => editor.richCommand("insertUnorderedList")}
                  />
                  <Tool
                    icon={<Quote />}
                    label={t("Trích dẫn", "Quote")}
                    disabled={disabled || editor.mode !== "rich"}
                    onClick={() =>
                      editor.richCommand("formatBlock", "BLOCKQUOTE")
                    }
                  />
                  <Tool
                    icon={<Code2 />}
                    label={t("Code / thuật ngữ", "Code / terminology")}
                    disabled={disabled || editor.mode !== "rich"}
                    onClick={() => editor.richCommand("formatBlock", "PRE")}
                  />
                </div>
                <div className="ml-auto flex items-center gap-2">
                  <ActionButton
                    size="sm"
                    variant="secondary"
                    className="min-h-11"
                    disabled={disabled}
                    onClick={() => editor.importRef.current?.click()}
                    icon={<FileUp className="h-3.5 w-3.5" />}
                  >
                    {t("Nhập tệp", "Import")}
                  </ActionButton>
                  <input
                    ref={editor.importRef}
                    type="file"
                    accept=".txt,.md,.markdown,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    disabled={disabled}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void editor.importFile(file);
                    }}
                  />
                  <label className="relative">
                    <Eye className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <span className="sr-only">
                      {t("Chế độ soạn thảo", "Editor mode")}
                    </span>
                    <select
                      value={editor.mode}
                      disabled={disabled}
                      onChange={(event) =>
                        editor.changeMode(
                          event.target.value as typeof editor.mode,
                        )
                      }
                      className="min-h-11 rounded-lg border border-border bg-card py-1 pl-7 pr-2 text-xs text-foreground outline-none disabled:opacity-50"
                    >
                      <option value="rich">{t("Rich text", "Rich text")}</option>
                      <option value="source">Markdown</option>
                      <option value="preview">{t("Đọc", "Preview")}</option>
                    </select>
                  </label>
                </div>
              </div>
            </details>
          ) : null}
              {extraInfo}
            </div>
          </aside>
        </div>
      ) : null}
    </section>
  );
}

function Tool({
  icon,
  label,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <ActionButton
      size="sm"
      variant="ghost"
      aria-label={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="min-h-11 min-w-11 px-2"
      icon={icon}
    >
      <span className="sr-only">{label}</span>
    </ActionButton>
  );
}
