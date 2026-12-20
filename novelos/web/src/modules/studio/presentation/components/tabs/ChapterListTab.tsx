import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { useChapterListController } from "@/modules/studio/presentation/hooks/useChapterListController";
import { ChapterListAiToolbar } from "@/modules/studio/presentation/components/chapter-list/organisms/ChapterListAiToolbar";
import { ChapterListHeader } from "@/modules/studio/presentation/components/chapter-list/molecules/ChapterListHeader";
import { OutlineChapterWorkflowHeader } from "@/modules/studio/presentation/components/outline/OutlineChapterWorkflowHeader";
import { ChapterListTable } from "@/modules/studio/presentation/components/chapter-list/organisms/ChapterListTable";
import { ChapterListFilterBar } from "@/modules/studio/presentation/components/chapter-list/molecules/ChapterListFilterBar";
import { ChapterGraphPanel } from "@/modules/studio/presentation/components/chapter-list/organisms/ChapterGraphPanel";
import { ChapterReadyVersions } from "@/modules/studio/presentation/components/chapter-list/organisms/ChapterReadyVersions";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";

export function ChapterListTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const controller = useChapterListController(studio);
  const { view, browser } = controller;

  if (!view) {
    return <LoadingView className="min-h-[40vh]" message={t("Đang tải danh sách chương…", "Loading chapter list…")} />;
  }

  return (
    <div className="grid gap-4 pb-28">
      <ChapterListHeader controller={controller} />
      {controller.fallbackPrompt ? <GptFallbackPrompt prompt={controller.fallbackPrompt} onClose={() => controller.setFallbackPrompt("")} /> : null}

      <ChapterListFilterBar
        displayMode={browser.displayMode}
        setDisplayMode={browser.setDisplayMode}
        chapterQuery={browser.chapterQuery}
        setChapterQuery={browser.setChapterQuery}
        outlineFilter={browser.outlineFilter}
        setOutlineFilter={browser.setOutlineFilter}
        chapterStatus={browser.chapterStatus}
        setChapterStatus={browser.setChapterStatus}
        outlineNodes={browser.outlineNodes}
        listCount={browser.filteredRowEntries.length}
        graphCount={browser.filteredChapterGraphNodes.length}
      />

      {browser.displayMode === "list" && <ChapterListTable controller={controller} />}

      {browser.displayMode === "graph" && (
        <ChapterGraphPanel
          projectId={studio.data?.project.id ?? ""}
          remoteProjectId={studio.data?.cloudSync.remoteProjectId}
          graph={studio.data?.storyGraph}
          nodes={browser.filteredChapterGraphNodes}
          order={browser.chapterGraphOrder}
          chapterNodeCount={browser.chapterGraphNodes.length}
          onOpenChapter={(chapter) => void controller.openWriter(chapter)}
          onOpenOutline={() => studio.setTab("outline")}
          onOpenForeshadow={() => studio.setTab("foreshadowing")}
          onOpenSource={(path) => void studio.openFile({ path }, "source")}
          reload={studio.reload}
        />
      )}

      <ChapterListAiToolbar controller={controller} />
      <OutlineChapterWorkflowHeader mode="chapters" graph={studio.data?.storyGraph} onNavigate={(action) => studio.setTab(action === "write" ? "editor" : action === "outline" ? "outline" : "plans")} />
      <ChapterReadyVersions versions={view.readyVersions} />
    </div>
  );
}
