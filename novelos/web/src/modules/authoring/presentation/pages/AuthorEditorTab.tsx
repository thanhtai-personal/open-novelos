import {
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Files,
  ListTree,
  Radio,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { AuthorAiChat } from "@/modules/authoring/presentation/components/AuthorAiChat";
import { AuthorChapterEditor } from "@/modules/authoring/presentation/components/AuthorChapterEditor";
import { AuthorEditorHeader, ChapterJumpInput } from "@/modules/authoring/presentation/components/AuthorEditorHeader";
import { EditorContextPanel } from "@/modules/authoring/presentation/components/EditorContextPanel";
import { ChapterVersionsDrawer } from "@/modules/authoring/presentation/components/ChapterVersionsDrawer";
import { AuthorDocumentVersionPanel } from "@/modules/authoring/presentation/components/AuthorDocumentVersionPanel";
import { SceneBeatPanel } from "@/modules/authoring/presentation/components/SceneBeatPanel";
import { SettlementWorldStateNotice } from "@/modules/authoring/presentation/components/SettlementWorldStateNotice";
import { useAuthorEditorController } from "@/modules/authoring/presentation/hooks/useAuthorEditorController";
import { useAuthorEditorLayout } from "@/modules/authoring/presentation/hooks/useAuthorEditorLayout";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { ChapterRail, ContextGlance } from "@/modules/authoring/presentation/components/AuthorEditorSidebars";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { useAuthorLocalSaveSync } from "@/modules/authoring/presentation/hooks/useAuthorLocalSaveSync";
import { markdownEquivalent } from "@/modules/authoring/presentation/utils/rich-markdown";

export function AuthorEditorTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const author = useAuthorEditorController(studio);
  const localSaveSync = useAuthorLocalSaveSync();
  const {
    contextMode,
    focusMode,
    scenePlanOpen,
    mobileToolsOpen,
    setContextMode,
    setFocusMode,
    setScenePlanOpen,
    setMobileToolsOpen,
  } = useAuthorEditorLayout();
  const [chapterPickerOpen, setChapterPickerOpen] = useState(false);
  useEffect(() => {
    if (!mobileToolsOpen && !scenePlanOpen && !author.aiDrawerOpen && !chapterPickerOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMobileToolsOpen(false);
      setScenePlanOpen(false);
      setChapterPickerOpen(false);
      author.setAiDrawerOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [mobileToolsOpen, scenePlanOpen, chapterPickerOpen, author]);

  if (author.loadState === "error") return <div className="xianxia-panel border-destructive/30 p-5 text-sm text-destructive">{author.error}</div>;
  if (author.loadState === "loading") return <LoadingView className="min-h-[55vh]" message={t("Đang tải trình soạn thảo…", "Loading the editor…")} />;
  if (author.loadState === "unavailable") {
    return (
      <div className="grid min-h-[55vh] place-items-center border-y border-border p-6">
        <div className="max-w-xl border-l-2 border-primary pl-5">
          <BookOpenCheck className="h-8 w-8 text-primary" />
          <h2 className="mt-4 text-xl font-semibold text-foreground">{t("Chưa có không gian viết chương", "Chapter workspace is unavailable")}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("Dàn ý và danh sách chương chỉ là công cụ hỗ trợ; tác giả vẫn có thể viết tự do khi không gian làm việc đã mở. Hãy thử tải lại danh sách chương hoặc kiểm tra không gian làm việc cục bộ.", "Outline and chapter list are optional aids; authors can write freely once the workspace opens. Try reloading the chapter list or check the Local Workspace.")}</p>
          <ActionButton className="mt-5" variant="primary" onClick={() => studio.setTab("plans")} icon={<BookOpenCheck className="h-4 w-4" />}>{t("Kiểm tra Danh sách chương", "Check chapter list")}</ActionButton>
        </div>
      </div>
    );
  }
  if (!author.workspace || !studio.data) return <div className="xianxia-panel border-destructive/30 p-5 text-sm text-destructive">{t("Không thể xác định không gian làm việc của chương đã chọn.", "Unable to resolve the selected chapter workspace.")}</div>;

  const data = studio.data;
  const latestReady = author.contentVersions?.ready[0] ?? null;
  const activeReady = author.contentVersions?.ready.find((row) => row.active) ?? null;
  const chapterIndex = Math.max(0, author.chapters.findIndex((row) => row.chapter === author.workspace?.chapter));
  const previousChapter = chapterIndex > 0 ? author.chapters[chapterIndex - 1] : null;
  const nextChapter = chapterIndex < author.chapters.length - 1 ? author.chapters[chapterIndex + 1] : null;
  const checkpoint = data.story.plan.continuityChecks[0] ?? data.story.plan.constraints[0] ?? "";
  const openTimelineAfterSave = async () => {
    if (!(await author.saveNow())) return;
    studio.setTab("timeline");
  };
  const assistant = (
    <AuthorAiChat
      models={author.modelOptions}
      selectedModelId={author.selectedModelId || author.modelOptions[0]?.id || ""}
      onModelChange={author.setSelectedModelId}
      busy={author.ai.busy}
      onAsk={author.ai.ask}
      onCancel={author.ai.cancel}
      onApply={author.ai.apply}
      hasSelection={author.hasSelection}
      autoApplyDefault
      onClose={author.aiDrawerOpen ? () => author.setAiDrawerOpen(false) : undefined}
      fallbackPrompt={author.ai.fallbackPrompt}
      onCloseFallbackPrompt={() => author.ai.setFallbackPrompt("")}
    />
  );

  return (
    <div className={focusMode ? "fixed inset-0 z-[65] min-w-0 overflow-y-auto bg-background px-3 pb-36 sm:px-6 md:pb-24" : "relative min-w-0 pb-36 md:pb-24"}>
      <AuthorEditorHeader
        workspace={author.workspace}
        chapters={author.chapters}
        wordCount={author.wordCount}
        saved={markdownEquivalent(author.content, author.savedContent)}
        activeReady={activeReady}
        selectionText={author.hasSelection ? author.selection.text : ""}
        canUndoAi={author.ai.canUndo}
        saving={author.saving}
        resettingRaw={author.versions.resettingRaw}
        rawAvailable={Boolean(author.contentVersions?.raw.length)}
        publishingReady={author.versions.publishingReady}
        activatingReady={author.versions.activatingReady}
        latestReady={latestReady}
        canPublish={Boolean(author.content.trim())}
        onSwitchChapter={(chapter) => void author.switchChapter(chapter)}
        onUndoAi={() => void author.ai.undo()}
        onOpenAi={() => author.setAiDrawerOpen(true)}
        onResetRaw={() => void author.versions.resetRawNow()}
        onOpenVersions={() => author.setVersionsOpen(true)}
        onSave={() => void author.saveNow()}
        onPublishReady={() => void author.versions.publishReadyNow()}
        onActivateLatestReady={() => void author.versions.activateLatestReadyNow()}
        focusMode={focusMode}
        onExitFocus={() => setFocusMode(false)}
        onEnterFocus={() => { setContextMode(null); setFocusMode(true); }}
        onOpenContext={() => setContextMode("canon")}
        onOpenScenePlan={() => setScenePlanOpen(true)}
      />
      <InlineNotice show={Boolean(author.error)} tone="error" visibleClassName="" className="my-3 px-3 py-2.5">
        <div className="flex items-start justify-between gap-3"><span>{author.error}</span><button type="button" aria-label={t("Đóng lỗi", "Dismiss error")} onClick={() => author.setError("")} className="shrink-0 text-destructive/70 hover:text-destructive"><X className="h-3.5 w-3.5" /></button></div>
      </InlineNotice>
      <InlineNotice show={Boolean(author.saveNotice)} tone={author.saveNotice?.tone ?? "warning"} visibleClassName="" className="my-3 px-3 py-2.5">
        {author.saveNotice?.message}
      </InlineNotice>
      {!focusMode && author.versions.settlementFeedback ? (
        <SettlementWorldStateNotice
          feedback={author.versions.settlementFeedback}
          activeTimelineChapter={data.inspector.chapterTimeline.latestChapter}
          timelineStale={data.inspector.chapterTimeline.stale}
          onOpenTimeline={openTimelineAfterSave}
          onDismiss={author.versions.clearSettlementFeedback}
        />
      ) : null}

      <div className="editor-writing-layout" data-context={focusMode ? contextMode ? "focus-open" : "focus" : contextMode ? "open" : "closed"}>
        {!focusMode && !contextMode ? <ChapterRail rows={author.chapters} currentChapter={author.workspace.chapter} total={author.chapters.length} onSelect={(chapter) => void author.switchChapter(chapter)} /> : null}

        <AuthorChapterEditor
          value={author.content}
          chapterNumber={author.workspace.chapter}
          chapterTitle={author.workspace.title}
          chapterMeta={`${t("Bản thảo tác giả", "Author manuscript")} · ${localizeUiEnum(data.story.plan.status, t)}`}
          checkpoint={checkpoint}
          onChange={author.setContent}
          onSelectionChange={author.setSelection}
          onSave={() => void author.saveNow()}
          saving={author.saving}
          saved={markdownEquivalent(author.content, author.savedContent)}
          focusMode={focusMode}
          mobileBottomBar
        />

        {!focusMode && !contextMode ? <ContextGlance data={data} onOpenCanon={() => setContextMode("canon")} onOpenOutline={() => setContextMode("outline")} /> : null}
        {contextMode ? (
          <>
            <button type="button" className="editor-context-backdrop" aria-label={t("Đóng ngữ cảnh", "Close context")} onClick={() => setContextMode(null)} />
            <div className="editor-context-slot xl:sticky xl:top-14 xl:h-[calc(100dvh-5.5rem)] xl:overflow-y-auto">
              <EditorContextPanel
                data={data}
                chapter={author.workspace.chapter}
                mode={contextMode}
                exactContextAudit={author.ai.lastContextAudit}
                onModeChange={setContextMode}
                onClose={() => setContextMode(null)}
              />
            </div>
          </>
        ) : null}
      </div>

      <AuthorDocumentVersionPanel
        remoteProjectId={studio.data?.cloudSync.remoteProjectId}
        sourceRef={author.workspace.draftPath}
        onUpgrade={async () => {
          if (!(await author.saveNow())) return;
          const error = await localSaveSync.upgradeVersion(
            studio.data!.cloudSync.remoteProjectId,
            author.workspace!.draftPath,
          );
          if (error) author.setError(error);
        }}
      />

      <div className="editor-mobile-commandbar">
        <button
          type="button"
          disabled={!previousChapter}
          onClick={() => previousChapter && void author.switchChapter(previousChapter.chapter)}
          className="xianxia-toolbar-control inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 px-2 text-xs disabled:opacity-30"
          aria-label={t("Chương trước", "Previous chapter")}
        >
          <ChevronLeft className="h-4 w-4 shrink-0" />
          <span className="hidden min-[430px]:inline">{t("Trước", "Prev")}</span>
        </button>
        <button
          type="button"
          onClick={() => setChapterPickerOpen(true)}
          aria-haspopup="dialog"
          style={{ flex: "1 1 7.5rem", minWidth: "7.5rem" }}
          className="xianxia-toolbar-control inline-flex min-h-11 items-center justify-center gap-1 px-1.5 text-xs"
        >
          <ListTree className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">{t("Chọn chương", "Choose chapter")}</span>
        </button>
        <button
          type="button"
          disabled={!nextChapter}
          onClick={() => nextChapter && void author.switchChapter(nextChapter.chapter)}
          className="xianxia-toolbar-control inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 px-2 text-xs disabled:opacity-30"
          aria-label={t("Chương tiếp", "Next chapter")}
        >
          <span className="hidden min-[430px]:inline">{t("Sau", "Next")}</span>
          <ChevronRight className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => void author.saveNow()}
          disabled={author.saving || markdownEquivalent(author.content, author.savedContent)}
          className="xianxia-primary-action inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 px-3 text-xs font-semibold disabled:opacity-40"
        >
          <Save className="h-4 w-4" />
          {t("Lưu", "Save")}
        </button>
        <button
          type="button"
          onClick={() => setMobileToolsOpen(true)}
          aria-label={t("Công cụ", "Tools")}
          className="xianxia-toolbar-control inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 px-2 text-xs"
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" />
          <span className="hidden min-[430px]:inline">{t("Công cụ", "Tools")}</span>
        </button>
      </div>

      {chapterPickerOpen && author.workspace ? (
        <div className="fixed inset-0 z-[90] md:hidden">
          <button
            type="button"
            aria-label={t("Đóng danh sách chương", "Close chapter list")}
            onClick={() => setChapterPickerOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t("Chọn chương", "Choose chapter")}
            className="xianxia-sidebar absolute inset-x-0 bottom-0 flex max-h-[82dvh] flex-col rounded-t-xl border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          >
            <header className="sticky top-0 z-10 mb-3 flex shrink-0 items-center justify-between border-b border-border bg-[var(--sidebar-surface)] pb-3 pt-1">
              <h2 className="text-base font-semibold text-foreground">{t("Chọn chương", "Choose chapter")}</h2>
              <button type="button" onClick={() => setChapterPickerOpen(false)} aria-label={t("Đóng", "Close")} className="relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </header>
            <ChapterJumpInput currentChapter={author.workspace.chapter} onSwitchChapter={(chapter) => { setChapterPickerOpen(false); void author.switchChapter(chapter); }} />
            <div className="mt-3 grid min-h-0 gap-1 overflow-y-auto">
              {author.chapters.map((row) => (
                <button
                  key={row.chapter}
                  type="button"
                  aria-current={row.chapter === author.workspace?.chapter || undefined}
                  onClick={() => { setChapterPickerOpen(false); void author.switchChapter(row.chapter); }}
                  className={`flex min-h-11 items-center gap-2 rounded px-3 text-left text-sm ${row.chapter === author.workspace?.chapter ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-card hover:text-foreground"}`}
                >
                  <span className="shrink-0 font-mono text-[11px] uppercase">{t("Chương", "Chapter")} {row.chapter}</span>
                  <span className="line-clamp-2 min-w-0 break-words leading-snug">{row.title || t("Chưa đặt tên", "Untitled")}</span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      ) : null}

      {mobileToolsOpen ? (
        <div className="fixed inset-0 z-[90] md:hidden">
          <button
            type="button"
            aria-label={t("Đóng công cụ chương", "Close chapter tools")}
            onClick={() => setMobileToolsOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <aside className="xianxia-sidebar absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-t-xl border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <header className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <div>
                <div className="editorial-kicker">{t("Tác vụ đạo chương", "Chapter operations")}</div>
                <h2 className="mt-1 text-base font-semibold text-foreground">{t("Công cụ bản thảo", "Manuscript tools")}</h2>
              </div>
              <button type="button" onClick={() => setMobileToolsOpen(false)} aria-label={t("Đóng", "Close")} className="grid h-11 w-11 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </header>
            <div className="grid gap-2">
              <ChapterJumpInput currentChapter={author.workspace.chapter} onSwitchChapter={(chapter) => void author.switchChapter(chapter)} />
              <ActionButton variant="secondary" onClick={() => { setMobileToolsOpen(false); setContextMode("outline"); }} icon={<ListTree className="h-4 w-4" />}>{t("Dàn ý", "Outline")}</ActionButton>
              <ActionButton variant="ai" onClick={() => { setMobileToolsOpen(false); author.setAiDrawerOpen(true); }} icon={<Sparkles className="h-4 w-4" />}>{t("Gợi ý AI", "AI suggest")}</ActionButton>
              <ActionButton variant="secondary" onClick={() => { setMobileToolsOpen(false); setContextMode("canon"); }} icon={<BookOpenCheck className="h-4 w-4" />}>{t("Tàng Thư Các", "Library Pavilion")}</ActionButton>
              <ActionButton variant="secondary" onClick={() => { setMobileToolsOpen(false); setFocusMode(!focusMode); }} icon={<Sparkles className="h-4 w-4" />}>{focusMode ? t("Thoát tập trung", "Exit focus") : t("Chế độ tập trung", "Focus mode")}</ActionButton>
              <ActionButton variant="primary" onClick={() => void author.saveNow()} disabled={author.saving || markdownEquivalent(author.content, author.savedContent)} loading={author.saving} icon={<Save className="h-4 w-4" />}>{t("Lưu", "Save")}</ActionButton>
              <ActionButton variant="secondary" onClick={() => { setMobileToolsOpen(false); setScenePlanOpen(true); }} icon={<ListTree className="h-4 w-4" />}>{t("Cảnh / Nhịp", "Scene / Beat")}</ActionButton>
              {author.ai.canUndo ? <ActionButton variant="warning" onClick={() => void author.ai.undo()} icon={<RotateCcw className="h-4 w-4" />}>{t("Hoàn tác AI", "Undo AI")}</ActionButton> : null}
              <ActionButton variant="warning" onClick={() => void author.versions.resetRawNow()} disabled={author.saving || !author.contentVersions?.raw.length} loading={author.versions.resettingRaw} icon={<RotateCcw className="h-4 w-4" />}>{t("Đặt lại từ bản thô", "Reset from raw draft")}</ActionButton>
              <ActionButton variant="secondary" onClick={() => { setMobileToolsOpen(false); author.setVersionsOpen(true); }} icon={<Files className="h-4 w-4" />}>{t("Quản lý phiên bản", "Manage versions")}</ActionButton>
              <ActionButton variant="success" onClick={() => void author.versions.publishReadyNow()} disabled={author.saving || !author.content.trim()} loading={author.versions.publishingReady} icon={<Send className="h-4 w-4" />}>{t("Tạo bản sẵn sàng để đọc", "Create Ready for read")}</ActionButton>
              <ActionButton variant={latestReady?.active ? "success" : "secondary"} onClick={() => void author.versions.activateLatestReadyNow()} disabled={author.versions.activatingReady || !latestReady || latestReady.active} loading={author.versions.activatingReady} icon={<Radio className="h-4 w-4" />}>{latestReady?.active ? `${t("Đang dùng", "Active")} · v${String(latestReady.version ?? 0).padStart(3, "0")}` : t("Kích hoạt bản Sẵn sàng", "Activate Ready")}</ActionButton>
            </div>
          </aside>
        </div>
      ) : null}

      {scenePlanOpen ? (
        <div className="fixed inset-0 z-[88]"><button type="button" aria-label={t("Đóng kế hoạch Cảnh / Nhịp", "Close Scene / Beat plan")} onClick={() => setScenePlanOpen(false)} className="absolute inset-0 bg-black/70" /><aside className="xianxia-sidebar absolute inset-y-0 right-0 w-[min(96vw,34rem)] overflow-y-auto border-l border-border"><div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background px-4 py-3"><div><div className="editorial-kicker text-indigo-300">{t("Công cụ phụ", "Secondary tool")}</div><div className="mt-1 text-sm font-semibold text-foreground">{t("Cảnh / Nhịp", "Scene / Beat")}</div></div><button type="button" onClick={() => setScenePlanOpen(false)} aria-label={t("Đóng", "Close")} className="grid h-11 w-11 place-items-center border border-border text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button></div><SceneBeatPanel editor={author.scenePlan} fallbackPrompt={author.scenePlanFallbackPrompt} onCloseFallbackPrompt={() => author.setScenePlanFallbackPrompt("")} onGenerateAi={() => void author.generateScenePlanNow()} /></aside></div>
      ) : null}

      {author.aiDrawerPresence.mounted ? (
        <div className="fixed inset-0 z-[86]" aria-hidden={!author.aiDrawerPresence.visible}><button type="button" aria-label={t("Đóng trợ lý AI", "Close AI assistant")} onClick={() => author.setAiDrawerOpen(false)} data-visible={author.aiDrawerPresence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/65" /><aside data-visible={author.aiDrawerPresence.visible} className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 w-[min(92vw,24rem)] overflow-hidden border-l border-jade/15">{assistant}</aside></div>
      ) : null}

      <ChapterVersionsDrawer projectId={author.projectId} remoteProjectId={studio.data?.cloudSync.remoteProjectId} chapter={author.workspace.chapter} open={author.versionsOpen} onClose={() => author.setVersionsOpen(false)} onReadyCreated={author.handleVersionsChanged} />
    </div>
  );
}
