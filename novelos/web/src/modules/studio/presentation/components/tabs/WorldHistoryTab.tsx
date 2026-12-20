import { BarChart3, BookMarked, Flag, GitBranch, Layers3 } from "lucide-react";
import { useState } from "react";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { useWorldHistoryView } from "@/modules/studio/presentation/hooks/useWorldHistoryView";
import { EmptyState } from "@/modules/studio/presentation/components/StudioUi";
import { WorldEpochRail } from "@/modules/studio/presentation/components/world-history/WorldEpochRail";
import { WorldHistoryDetail } from "@/modules/studio/presentation/components/world-history/WorldHistoryDetail";
import { WorldTierStrip } from "@/modules/studio/presentation/components/world-history/WorldTierStrip";
import { SourceTab } from "@/modules/studio/presentation/components/tabs/SourceTab";
import "@/modules/studio/presentation/components/world-history/worldHistory.css";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { SecondaryDrawerButton, StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";

export function WorldHistoryTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const [viewMode, setViewMode] = useState<"list" | "chronicle">("list");
  const graph = studio.data?.storyGraph;
  return <div className="grid gap-3">
    <nav aria-label={t("Chế độ xem thế giới", "World view mode")} className="flex gap-2">
      <button type="button" aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")}
        className="rounded-md border border-border px-3 py-2 text-xs text-foreground hover:bg-secondary aria-pressed:border-jade/40 aria-pressed:bg-jade/10">
        {t("Danh sách", "List")}
      </button>
      <button type="button" aria-pressed={viewMode === "chronicle"} onClick={() => setViewMode("chronicle")}
        className="rounded-md border border-border px-3 py-2 text-xs text-foreground hover:bg-secondary aria-pressed:border-jade/40 aria-pressed:bg-jade/10">
        {t("Biên niên đồ thị", "Graph chronicle")}
      </button>
    </nav>
    {viewMode === "list" ? <SourceTab studio={studio} worldOnly />
      : graph ? <WorldHistoryContent graph={graph} studio={studio} />
        : <p className="text-sm text-muted-foreground">{t("Chưa có Story Graph.", "Story Graph is unavailable.")}</p>}
  </div>;
}

function WorldHistoryContent({ graph, studio }: { graph: StoryGraphView; studio: StudioController }) {
  const { t } = useUiLanguage();
  const [detailOpen, setDetailOpen] = useState(false);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const view = useWorldHistoryView(graph);

  if (!view.history.epochs.length) {
    return (
      <div className="world-history-empty">
        <BookMarked className="h-8 w-8 text-emerald-300" />
        <EmptyState
          title={t("Dự án chưa có lịch sử thế giới", "Project has no world history yet")}
          text={t("Tạo các nút thuộc kiểu phụ world-epoch rồi nối chúng bằng cạnh world_epoch_next. NovelOS sẽ dựng màn hình biên niên trực tiếp từ đồ thị truyện sau lần đồng bộ kế tiếp.", "Create world-epoch subtype nodes and connect them with world_epoch_next edges. NovelOS will build the chronicle directly from the story graph after the next sync.")}
        />
      </div>
    );
  }

  return (
    <div className="world-history">
      <header className="flex items-center gap-2 border-b border-border pb-2">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold text-foreground">{t("Lịch sử thế giới", "World history")}</h1>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {view.history.counts.epochs} {t("đại kỷ nguyên", "major epochs")} · {view.history.counts.tiers} {t("cấp thế giới", "world tiers")} · {view.history.counts.outlines} {t("dàn ý được neo", "anchored outlines")}
          </p>
        </div>
        <SecondaryDrawerButton label={t("Chỉ số thế giới", "World metrics")} icon={<BarChart3 className="h-4 w-4" />} onClick={() => setMetricsOpen(true)} />
      </header>
      <StudioSecondaryDrawer open={metricsOpen} title={t("Chỉ số thế giới", "World metrics")} subtitle={t("Theo dõi sự chuyển tầng của thế giới, những biến cố để lại nhân quả và vị trí của dàn ý hiện tại trong toàn bộ đại sử.", "Track world-tier transitions, causally significant events, and the position of the current outline within the greater history.")} onClose={() => setMetricsOpen(false)}>
        <dl className="world-history-metrics">
          <div><dt><Layers3 className="h-4 w-4" /> {t("Cấp thế giới", "World tiers")}</dt><dd>{view.history.counts.tiers}</dd></div>
          <div><dt><Flag className="h-4 w-4" /> {t("Đại kỷ nguyên", "Major epochs")}</dt><dd>{view.history.counts.epochs}</dd></div>
          <div><dt><GitBranch className="h-4 w-4" /> {t("Dàn ý được neo", "Anchored outlines")}</dt><dd>{view.history.counts.outlines}</dd></div>
        </dl>
      </StudioSecondaryDrawer>

      <div>
        <WorldTierStrip
          tiers={view.history.tiers}
          selectedTierId={view.selectedTierId}
          onSelect={(tierId) => {
            view.selectTier(tierId);
          }}
        />
      </div>

      <div>
        <div className="min-w-0">
          <WorldEpochRail
            epochs={view.visibleEpochs}
            activeId={view.selectedEpoch?.id ?? null}
            currentId={view.history.currentEpochId}
            onSelect={(epochId) => {
              view.selectEpoch(epochId);
              setDetailOpen(true);
            }}
          />
        </div>
      </div>
      <StudioSecondaryDrawer open={detailOpen} wide title={t("Chi tiết kỷ nguyên", "Epoch detail")} onClose={() => setDetailOpen(false)}>
          {view.selectedEpoch ? (
            <WorldHistoryDetail
              key={view.selectedEpoch.id}
              epoch={view.selectedEpoch}
              tier={view.selectedTier}
              capabilities={view.relatedCapabilities}
              graphNodes={graph.nodes}
              graphEdges={graph.edges}
              onOpenSource={(path) => void studio.openFile({ path }, "source")}
            />
          ) : (
            <EmptyState title={t("Không có kỷ nguyên trong cấp này", "No epochs in this tier")} text={t("Chọn “Tất cả đại kỷ nguyên”, hoặc bổ sung thông tin cấp kỷ nguyên cho các mốc còn thiếu trong nguồn.", "Choose “All major epochs”, or add epoch-tier information for the missing milestones in the source.")} />
          )}
      </StudioSecondaryDrawer>
    </div>
  );
}
