import {
  BookOpenText,
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Files,
  Focus,
  ListTree,
  Minimize2,
  Radio,
  RotateCcw,
  Save,
  Send,
} from "lucide-react";
import type { ChapterRegistryRow } from "@/modules/studio/domain/chapter-registry.types";
import { orderChapterRegistryRows } from "@/modules/studio/domain/chapter-registry-ordering.mjs";
import type { AuthoringWorkspace } from "@/modules/authoring/domain/authoring.types";
import type { ChapterContentVersion } from "@/modules/authoring/domain/content-versions.types";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiNumber } from "@/shared/i18n/formatters";

export function AuthorEditorHeader({
  workspace,
  chapters,
  wordCount,
  saved,
  activeReady,
  selectionText,
  canUndoAi,
  saving,
  resettingRaw,
  rawAvailable,
  publishingReady,
  activatingReady,
  latestReady,
  canPublish,
  onSwitchChapter,
  onUndoAi,
  onOpenAi,
  onResetRaw,
  onOpenVersions,
  onSave,
  onPublishReady,
  onActivateLatestReady,
  focusMode = false,
  onExitFocus,
  onEnterFocus,
  onOpenContext,
  onOpenScenePlan,
}: {
  workspace: AuthoringWorkspace;
  chapters: ChapterRegistryRow[];
  wordCount: number;
  saved: boolean;
  activeReady: ChapterContentVersion | null;
  selectionText: string;
  canUndoAi: boolean;
  saving: boolean;
  resettingRaw: boolean;
  rawAvailable: boolean;
  publishingReady: boolean;
  activatingReady: boolean;
  latestReady: ChapterContentVersion | null;
  canPublish: boolean;
  onSwitchChapter: (chapter: number) => void;
  onUndoAi: () => void;
  onOpenAi: () => void;
  onResetRaw: () => void;
  onOpenVersions: () => void;
  onSave: () => void;
  onPublishReady: () => void;
  onActivateLatestReady: () => void;
  focusMode?: boolean;
  onExitFocus?: () => void;
  onEnterFocus?: () => void;
  onOpenContext?: () => void;
  onOpenScenePlan?: () => void;
}) {
  const { language, t } = useUiLanguage();
  const orderedChapters = orderChapterRegistryRows(chapters);
  const chapterIndex = orderedChapters.findIndex((row) => row.chapter === workspace.chapter);
  const previousChapter = chapterIndex > 0 ? orderedChapters[chapterIndex - 1] : null;
  const nextChapter = chapterIndex >= 0 && chapterIndex < orderedChapters.length - 1 ? orderedChapters[chapterIndex + 1] : null;
  const selectedWordCount = selectionText.trim().split(/\s+/u).filter(Boolean).length;

  if (focusMode) {
    return (
      <header className="focus-editor-header sticky top-0 z-20 -mx-3 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-background px-3 py-2 sm:-mx-6 sm:px-6">
        <button
          type="button"
          onClick={() => onExitFocus?.()}
          aria-label={t("Thoát chế độ tập trung", "Exit focus")}
          className="inline-flex min-h-11 items-center gap-2 rounded bg-card px-2 font-mono text-[11px] uppercase tracking-[.08em] text-primary hover:text-foreground sm:px-3"
        >
          <Minimize2 className="h-4 w-4" />
          <span className="hidden sm:inline">{t("Thoát chế độ tập trung", "Exit focus")}</span>
        </button>

        <div className="flex min-w-0 items-center justify-center gap-1 sm:gap-3">
          <button
            type="button"
            disabled={!previousChapter}
            onClick={() => previousChapter && onSwitchChapter(previousChapter.chapter)}
            aria-label={t("Chương trước", "Previous chapter")}
            className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-25"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 text-center">
            <div className="truncate font-mono text-[10px] uppercase tracking-[.14em] text-primary">
              {t("Chương", "Chapter")} {workspace.chapter}
            </div>
            <div title={workspace.title} className="hidden break-words text-sm font-medium leading-snug text-foreground sm:line-clamp-2">{workspace.title}</div>
          </div>
          <button
            type="button"
            disabled={!nextChapter}
            onClick={() => nextChapter && onSwitchChapter(nextChapter.chapter)}
            aria-label={t("Chương tiếp", "Next chapter")}
            className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-25"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[.06em]">
          <span className={`hidden md:inline ${saved ? "text-jade" : "text-primary"}`}>
            ● {saving ? t("Đang lưu", "Saving") : saved ? t("Đã lưu", "Saved") : t("Chưa lưu", "Unsaved")}
          </span>
          <button
            type="button"
            onClick={() => onOpenContext?.()}
            className="grid h-11 w-11 place-items-center rounded border border-border text-muted-foreground hover:text-jade"
            aria-label={t("Mở Ngọc Giản", "Open Canon context")}
          >
            <BookOpenText className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || saved}
            className="grid h-11 w-11 place-items-center rounded border border-border text-muted-foreground hover:text-primary disabled:opacity-35"
            aria-label={t("Lưu", "Save")}
          >
            <Save className="h-4 w-4" />
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="editor-chapter-ribbon sticky top-14 z-20 -mx-3 border-b border-border bg-background sm:-mx-5 lg:-mx-6">
      <div className="hidden">
        <button
          type="button"
          disabled={!previousChapter}
          onClick={() => previousChapter && onSwitchChapter(previousChapter.chapter)}
          aria-label={t("Chương trước", "Previous chapter")}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 rounded border border-border px-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" />{t("Trước", "Prev")}
        </button>
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] uppercase tracking-[.14em] text-primary">{t("Đang viết", "Writing")}</div>
          <div className="mt-0.5 truncate text-xs font-medium text-foreground">
            {t("Chương", "Chapter")} {workspace.chapter}: {workspace.title}
          </div>
        </div>
        <div className="shrink-0 text-right font-mono text-[10px] uppercase tracking-[.08em] text-muted-foreground">
          <div className={saved ? "text-jade" : "text-primary"}>
            ● {saving ? t("Đang lưu", "Saving") : saved ? t("Đã lưu", "Saved") : t("Chưa lưu", "Unsaved")}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenContext?.()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:border-jade/50 hover:text-jade"
          aria-label={t("Mở Ngọc Giản", "Open Canon context")}
        >
          <BookOpenText className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onEnterFocus?.()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:border-primary/50 hover:text-primary"
          aria-label={t("Chế độ tập trung", "Focus mode")}
        >
          <Focus className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!nextChapter}
          onClick={() => nextChapter && onSwitchChapter(nextChapter.chapter)}
          aria-label={t("Chương sau", "Next chapter")}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 rounded border border-border px-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-30"
        >
          {t("Sau", "Next")}<ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="hidden min-w-0 items-center gap-2 px-5 py-2 md:flex lg:px-6">
        <button
          type="button"
          disabled={!previousChapter}
          onClick={() => previousChapter && onSwitchChapter(previousChapter.chapter)}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1 rounded px-2 text-xs text-muted-foreground hover:bg-card hover:text-foreground disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden max-w-40 truncate lg:inline">
            {previousChapter ? `${t("Trước", "Prev")} · ${t("Ch.", "Ch.")} ${previousChapter.chapter}: ${previousChapter.title}` : t("Chương trước", "Previous")}
          </span>
        </button>

        <label className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded bg-accent px-3 py-2 lg:max-w-md">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
          <span className="sr-only">{t("Chọn chương", "Choose chapter")}</span>
          <select
            value={workspace.chapter}
            onChange={(event) => onSwitchChapter(Number(event.target.value))}
            className="min-h-11 min-w-0 flex-1 appearance-none truncate border-0 bg-transparent text-center text-xs font-medium text-foreground outline-none"
          >
            {orderedChapters.map((row) => (
              <option key={row.chapter} value={row.chapter}>
                {t("Chương", "Chapter")} {row.chapter}: {row.title || t("Chưa đặt tên", "Untitled")}
              </option>
            ))}
          </select>
          <span className="hidden rounded bg-background px-2 py-1 font-mono text-[8px] uppercase tracking-[.11em] text-primary sm:inline">
            {t("Đang viết", "Writing")}
          </span>
        </label>

        <button
          type="button"
          disabled={!nextChapter}
          onClick={() => nextChapter && onSwitchChapter(nextChapter.chapter)}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1 rounded px-2 text-xs text-muted-foreground hover:bg-card hover:text-foreground disabled:opacity-30"
        >
          <span className="hidden max-w-40 truncate lg:inline">
            {nextChapter ? `${t("Sau", "Next")} · ${t("Ch.", "Ch.")} ${nextChapter.chapter}: ${nextChapter.title}` : t("Chương sau", "Next")}
          </span>
          <ChevronRight className="h-4 w-4" />
        </button>

        <div className="ml-auto hidden shrink-0 items-center gap-3 font-mono text-[10px] uppercase tracking-[.07em] text-muted-foreground lg:flex">
          <span>{formatUiNumber(wordCount, language)} {t("từ", "words")}</span>
          {selectionText.trim() ? <span className="text-jade">{selectedWordCount} {t("đang chọn", "selected")}</span> : null}
          <span className={saved ? "text-jade" : "text-primary"}>
            ● {saving ? t("Đang lưu", "Saving") : saved ? t("Đã lưu", "Saved") : t("Chưa lưu", "Unsaved")}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onEnterFocus?.()}
          className="xianxia-toolbar-control inline-flex min-h-11 shrink-0 items-center gap-1.5 px-3 font-mono text-[10px] uppercase tracking-[.07em]"
        >
          <Focus className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">{t("Tập trung", "Focus")}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenContext?.()}
          className="xianxia-toolbar-control inline-flex min-h-11 shrink-0 items-center gap-1.5 px-3 font-mono text-[10px] uppercase tracking-[.07em]"
        >
          <BookOpenText className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">{t("Ngữ cảnh", "Context")}</span>
        </button>

        <details className="group relative shrink-0">
          <summary className="xianxia-toolbar-control flex min-h-11 cursor-pointer items-center list-none items-center gap-1.5 px-3 font-mono text-[10px] uppercase tracking-[.07em]">
            <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180" />
            <span className="hidden xl:inline">{t("Công cụ", "Tools")}</span>
          </summary>
          <div className="absolute right-0 top-11 z-40 grid w-[min(90vw,20rem)] gap-2 rounded border border-border bg-card p-3">
            <ChapterJumpInput currentChapter={workspace.chapter} onSwitchChapter={onSwitchChapter} />
            {onOpenScenePlan ? (
              <ActionButton size="sm" variant="secondary" className="min-h-11" onClick={onOpenScenePlan} icon={<ListTree className="h-3.5 w-3.5" />}>
                {t("Cảnh / Nhịp", "Scene / Beat")}
              </ActionButton>
            ) : null}
            {canUndoAi ? <ActionButton size="sm" variant="warning" className="min-h-11" onClick={onUndoAi} icon={<RotateCcw className="h-3.5 w-3.5" />}>{t("Hoàn tác AI", "Undo AI")}</ActionButton> : null}
            <ActionButton size="sm" variant="ai" className="min-h-11" onClick={onOpenAi} icon={<Bot className="h-4 w-4" />}>{t("Giao AI viết", "Ask AI to write")}</ActionButton>
            <ActionButton size="sm" variant="warning" className="min-h-11" onClick={onResetRaw} disabled={saving || !rawAvailable} loading={resettingRaw} icon={<RotateCcw className="h-3.5 w-3.5" />}>{t("Khôi phục bản thô", "Reset Raw")}</ActionButton>
            <ActionButton size="sm" variant="secondary" className="min-h-11" onClick={onOpenVersions} icon={<Files className="h-3.5 w-3.5" />}>{t("Phiên bản", "Versions")}</ActionButton>
            <ActionButton size="sm" variant="success" className="min-h-11" onClick={onPublishReady} disabled={saving || !canPublish} loading={publishingReady} icon={<Send className="h-3.5 w-3.5" />}>{t("Tạo bản độc giả", "Create reader version")}</ActionButton>
            <ActionButton size="sm" variant={latestReady?.active ? "success" : "secondary"} className="min-h-11" onClick={onActivateLatestReady} disabled={activatingReady || !latestReady || latestReady.active} loading={activatingReady} icon={<Radio className="h-3.5 w-3.5" />}>{latestReady?.active ? `${t("Đang dùng", "Active")} · v${String(latestReady.version ?? 0).padStart(3, "0")}` : t("Dùng bản độc giả này", "Use this reader version")}</ActionButton>
            {activeReady ? <div className="border-t border-border pt-2 font-mono text-[10px] uppercase text-jade">{t("Đang dùng", "Active")} · v{String(activeReady.version ?? 0).padStart(3, "0")}</div> : null}
          </div>
        </details>

        <button
          type="button"
          onClick={onSave}
          disabled={saving || saved}
          className="xianxia-primary-action inline-flex min-h-11 items-center gap-2 px-3 text-xs font-semibold disabled:opacity-35"
        >
          <Save className="h-3.5 w-3.5" />
          {t("Lưu", "Save")}
        </button>
      </div>
    </header>
  );
}

export function ChapterJumpInput({
  currentChapter,
  onSwitchChapter,
}: {
  currentChapter: number;
  onSwitchChapter: (chapter: number) => void;
}) {
  const { t } = useUiLanguage();
  const openChapter = (value: string) => {
    const next = Number(value);
    if (Number.isInteger(next) && next > 0 && next !== currentChapter) onSwitchChapter(next);
  };

  return (
    <label className="grid gap-1.5 rounded border border-border bg-background/40 p-3 text-xs text-muted-foreground">
      {t("Mở số chương bất kỳ", "Open any chapter number")}
      <input
        key={currentChapter}
        type="number"
        min={1}
        defaultValue={currentChapter}
        aria-label={t("Mở số chương bất kỳ", "Open any chapter number")}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          openChapter(event.currentTarget.value);
        }}
        className="min-h-11 rounded border border-input bg-input px-3 text-sm text-foreground outline-none focus:border-jade/60"
      />
    </label>
  );
}
