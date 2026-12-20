import { Network, Plus, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import type { StudioRow } from "@/modules/studio/domain/studio.view-types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { sourceOf, statusLabel, textOf } from "@/modules/studio/presentation/utils/studio-formatters";
import { EmptyState, FilePreviewBlock, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import { StoryGraphNodeDrawer } from "@/modules/studio/presentation/components/StoryGraphNodeDrawer";
import { useStoryGraphSelection } from "@/modules/studio/presentation/hooks/useStoryGraphSelection";
import { useStoryGraphCreateDrawer } from "@/modules/studio/presentation/hooks/useStoryGraphCreateDrawer";
import { SecondaryDrawerButton, StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

function ForeshadowingCard({ row, onOpen }: { row: StudioRow; onOpen: (path: string) => void }) {
  const { language, t } = useUiLanguage();
  const source = sourceOf(row);
  const status = textOf(row, "status") || "open";
  return (
    <div className="border-b border-slate-800 px-3 py-3 transition-colors hover:bg-slate-900/30">
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm leading-6 text-slate-200">{textOf(row, "setup") || t("Phục bút chưa có mô tả", "Foreshadowing has no description")}</div>
        <span className={`shrink-0 text-xs font-semibold ${status === "paid_off" ? "text-emerald-300" : "text-amber-300"}`}>{statusLabel(status, language)}</span>
      </div>
      {source.path && <button onClick={() => onOpen(source.path)} className="mt-3 block max-w-full truncate text-left text-xs font-medium text-emerald-300 transition-colors duration-200 hover:text-emerald-200">{t("Mở nguồn phục bút", "Open foreshadowing source")}</button>}
    </div>
  );
}

export function ForeshadowingTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const { data, foreshadowing, foreshadowingQuery, setForeshadowingQuery, foreshadowingStatus, setForeshadowingStatus, preview, openFile, sync } = studio;
  const create = useStoryGraphCreateDrawer();
  const [graphOpen, setGraphOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const graph = data?.storyGraph;
  const foreshadowNodes = useMemo(
    () => graph?.nodes.filter((node) => node.kind === "foreshadow") ?? [],
    [graph],
  );
  const selection = useStoryGraphSelection(graph, foreshadowNodes[0]?.id ?? null);
  const visibleNodes = useMemo(() => {
    if (!graph) return [];
    const primaryIds = new Set(foreshadowNodes.map((node) => node.id));
    const ids = new Set(primaryIds);
    for (const edge of graph.edges) {
      if (primaryIds.has(edge.from)) ids.add(edge.to);
      if (primaryIds.has(edge.to)) ids.add(edge.from);
    }
    return graph.nodes.filter((node) => ids.has(node.id));
  }, [foreshadowNodes, graph]);
  if (!data) return null;
  return (
    <div className="grid gap-4">
      <div><EditorialPageHeader compact eyebrow={t("Nhân quả trong truyện", "Narrative promises")} title={t("Phục bút", "Foreshadowing")} description={t("Theo dõi điểm gieo, điểm hồi đáp và bằng chứng trong chương mà không tự suy diễn dữ liệu ngoài nguồn.", "Track placements, payoffs, and chapter evidence without inventing data beyond source.")} /></div>
      <div className="flex flex-wrap items-center gap-2">
        <SecondaryDrawerButton label={t("Sơ đồ phục bút", "Foreshadowing map")} icon={<Network className="h-4 w-4" />} onClick={() => setGraphOpen(true)} />
        <ActionButton icon={<Plus className="h-4 w-4" />} onClick={() => create.beginCreate("foreshadow")}>
          {t("Thêm phục bút", "Add foreshadowing")}
        </ActionButton>
      </div>
      <StudioSecondaryDrawer open={graphOpen} wide title={t("Sơ đồ phục bút", "Foreshadowing map")} subtitle={`${foreshadowNodes.length} ${t("phục bút; điểm gieo, điểm hồi đáp và bằng chứng chương được nối với nhau.", "entries; placement, payoff, and chapter evidence are linked together.")}`} onClose={() => setGraphOpen(false)}>
        <StoryGraphCanvas
          nodes={visibleNodes}
          edges={graph?.edges ?? []}
          selectedId={selection.activeId}
          onSelect={selection.activate}
          compact
        />
      </StudioSecondaryDrawer>

      <Panel title={`${t("Phục bút", "Foreshadowing")} (${foreshadowing.length}/${data.inspector.foreshadowing.length})`} icon={<Sparkles className="h-4 w-4" />}>
        <div className="sticky top-0 z-20 mb-4 grid gap-2 bg-card/95 py-2 backdrop-blur sm:grid-cols-[1fr_10rem]">
          <input value={foreshadowingQuery} onChange={(event) => setForeshadowingQuery(event.target.value)} placeholder={t("Tìm phục bút hoặc nguồn...", "Search foreshadowing or sources...")} className="rounded-md border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
          <select value={foreshadowingStatus} onChange={(event) => setForeshadowingStatus(event.target.value)} className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50">
            <option value="all">{t("Tất cả", "All")}</option>
            <option value="open">{t("Chưa trả", "Open")}</option>
            <option value="paid_off">{t("Đã trả", "Paid off")}</option>
          </select>
        </div>
        {foreshadowing.length ? (
          <div className="max-h-[42dvh] overflow-auto border-t border-slate-800 sm:max-h-[54vh] xl:max-h-[68vh]">
            {foreshadowing.map((row, index) => <ForeshadowingCard key={textOf(row, "id") || `foreshadow-${index}`} row={row} onOpen={(path) => { setSourceOpen(true); void openFile({ path }, "source"); }} />)}
          </div>
        ) : (
          <EmptyState title={t("Chưa có phục bút phù hợp", "No matching foreshadowing")} text={t("NovelOS chỉ hiển thị dữ liệu suy ra từ nguồn hiện tại; không tự bịa phục bút để lấp giao diện.", "NovelOS only shows data inferred from the current source; it does not invent foreshadowing to fill the interface.")} action={<button onClick={() => void sync()} className="rounded-md border border-slate-700 px-3 py-2 text-xs transition-[background-color,border-color,color] duration-200 hover:bg-slate-800">{t("Kiểm tra đồng bộ", "Check sync")}</button>} />
        )}
      </Panel>
      <StudioSecondaryDrawer open={sourceOpen} wide title={t("Nguồn của phục bút", "Foreshadowing source")} onClose={() => setSourceOpen(false)}>
        {preview ? <FilePreviewBlock preview={preview} /> : <EmptyState title={t("Chọn một phục bút", "Select a foreshadowing item")} text={t("Mở nguồn để kiểm tra câu chữ gốc và tránh biến dữ liệu suy ra thành canon mới.", "Open the source to verify the original wording and avoid turning inferred data into new canon.")} />}
      </StudioSecondaryDrawer>

      {graph && (
        <StoryGraphNodeDrawer
          projectId={data.project.id}
          remoteProjectId={data.cloudSync.remoteProjectId}
          open={selection.drawerOpen || Boolean(create.createKind)}
          node={selection.activeNode}
          createKind={create.createKind}
          allNodes={graph.nodes}
          edges={graph.edges}
          reload={studio.reload}
          onClose={() => { create.closeCreate(); selection.closeDrawer(); }}
          onSelectNode={selection.activate}
          onSelectNodeId={(id) => { create.closeCreate(); selection.activateId(id); }}
          onOpenSource={(path) => void openFile({ path }, "source")}
          onOpenOutline={() => studio.setTab("outline")}
          onOpenForeshadow={() => studio.setTab("foreshadowing")}
        />
      )}
    </div>
  );
}
