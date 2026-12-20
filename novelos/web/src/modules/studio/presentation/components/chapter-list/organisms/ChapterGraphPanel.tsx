import { Plus } from "lucide-react";
import { useMemo } from "react";
import type { StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useStoryGraphSelection } from "@/modules/studio/presentation/hooks/useStoryGraphSelection";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import { StoryGraphNodeDrawer } from "@/modules/studio/presentation/components/StoryGraphNodeDrawer";
import { selectChapterScreenNodes } from "@/modules/studio/presentation/utils/storyGraphVisibility.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { useStoryGraphCreateDrawer } from "@/modules/studio/presentation/hooks/useStoryGraphCreateDrawer";

const CHAPTER_GRAPH_WINDOW_SIZE = 30;

export function ChapterGraphPanel({
  projectId,
  remoteProjectId,
  graph,
  nodes,
  order,
  chapterNodeCount,
  onOpenChapter,
  onOpenOutline,
  onOpenForeshadow,
  onOpenSource,
  reload,
}: {
  projectId: string;
  remoteProjectId?: string | null;
  graph: StoryGraphView | undefined;
  nodes: StoryGraphNode[];
  order: string[];
  chapterNodeCount: number;
  onOpenChapter: (chapter: number) => void;
  onOpenOutline: () => void;
  onOpenForeshadow: () => void;
  onOpenSource: (path: string) => void;
  reload: () => Promise<unknown>;
}) {
  const { t } = useUiLanguage();
  const create = useStoryGraphCreateDrawer();
  const selection = useStoryGraphSelection(graph, nodes[0]?.id ?? null);
  const visibleNodes = useMemo(
    () => graph
      ? selectChapterScreenNodes(graph.nodes, graph.edges, nodes.map((node) => node.id), selection.activeId, CHAPTER_GRAPH_WINDOW_SIZE)
      : [],
    [graph, nodes, selection.activeId],
  );

  return (
    <section className="grid gap-3">
      <StoryGraphCanvas
        nodes={visibleNodes}
        edges={graph?.edges ?? []}
        selectedId={selection.activeId}
        preferredOrderIds={order}
        onSelect={selection.activate}
      />
      {chapterNodeCount === 0 && (
        <div className="xianxia-panel p-4 text-sm leading-6 text-slate-500">
          {t("Sơ đồ truyện chưa có chương nào. Bạn có thể thêm chương đầu tiên ngay tại đây hoặc chỉnh bản nháp ở chế độ Danh sách.", "The story map has no chapters yet. Add the first chapter here or edit the draft in List mode.")}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <ActionButton icon={<Plus className="h-4 w-4" />} onClick={() => create.beginCreate("chapter")}>
          {t("Thêm chương", "Add chapter")}
        </ActionButton>
        <InstructionView
          title={t("Tương tác với đồ thị chương", "Working with the chapter graph")}
          tooltip={t("Sơ đồ chỉ hiện 30 chương một lúc; chương đang chọn sẽ mở rộng thêm các liên kết trực tiếp.", "The map shows 30 chapters at a time; the selected chapter expands its direct links.")}
          label={t("Cách dùng", "How to use")}
          tone="help"
        >
          <div className="grid gap-3">
            <p>{t("Sơ đồ chỉ hiện tối đa 30 chương khớp bộ lọc, rồi mở rộng các mục liên quan trực tiếp đến chương đang chọn.", "The map shows at most 30 chapters matching the filters, then expands items directly related to the selected chapter.")}</p>
            <p>{t("Bấm một chương để chọn và mở chi tiết. Đóng ngăn chi tiết không bỏ chương đang chọn.", "Select a chapter to open its details. Closing the drawer keeps the selection.")}</p>
            <p>{t("Dùng nút trong ngăn chi tiết để mở đúng chương trong trình soạn thảo.", "Use the drawer action to open the matching chapter in the editor.")}</p>
          </div>
        </InstructionView>
      </div>
      {graph && (
        <StoryGraphNodeDrawer
          projectId={projectId}
          remoteProjectId={remoteProjectId}
          open={selection.drawerOpen || Boolean(create.createKind)}
          node={selection.activeNode}
          createKind={create.createKind}
          allNodes={graph.nodes}
          edges={graph.edges}
          reload={reload}
          onClose={() => { create.closeCreate(); selection.closeDrawer(); }}
          onSelectNode={selection.activate}
          onSelectNodeId={(id) => { create.closeCreate(); selection.activateId(id); }}
          onOpenSource={onOpenSource}
          onOpenChapter={onOpenChapter}
          onOpenOutline={onOpenOutline}
          onOpenForeshadow={onOpenForeshadow}
        />
      )}
    </section>
  );
}
