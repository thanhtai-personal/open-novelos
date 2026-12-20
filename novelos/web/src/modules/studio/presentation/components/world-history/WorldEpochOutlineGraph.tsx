import { ChevronLeft, ChevronRight, Link2 } from "lucide-react";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { useWorldEpochOutlineGraph } from "@/modules/studio/presentation/hooks/useWorldEpochOutlineGraph";
import { GraphViewModeSwitch } from "@/modules/studio/presentation/components/graph/atoms/GraphViewModeSwitch";
import { StoryGraphList } from "@/modules/studio/presentation/components/graph/molecules/StoryGraphList";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function WorldEpochOutlineGraph({
  nodes,
  edges,
  epochId,
  totalOutlines,
}: {
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  epochId: string;
  totalOutlines: number;
}) {
  const { t } = useUiLanguage();
  const view = useWorldEpochOutlineGraph({ nodes, edges, epochId, totalOutlines });

  return (
    <section className="world-epoch-outline-graph" aria-label={t("Đồ thị dàn ý thuộc kỷ nguyên", "Epoch outline graph")}>
      <header>
        <div>
          <span className="world-history-section-label"><Link2 className="h-4 w-4" /> {t("Nút liên kết với kỷ nguyên", "Nodes linked to the epoch")}</span>
          <p>
            {view.firstVisible}–{view.lastVisible}/{view.subgraph.totalOutlines} {t("nút dàn ý · cạnh", "outline nodes · edge")} <code>outline_occurs_in_epoch</code>
          </p>
        </div>
        <GraphViewModeSwitch mode={view.mode} onChange={view.setMode} />
      </header>

      {view.mode === "graph" ? (
        <StoryGraphCanvas
          nodes={view.subgraph.nodes}
          edges={view.subgraph.edges}
          selectedId={epochId}
          preferredOrderIds={view.outlineOrder}
          positionById={view.positions}
          compact
        />
      ) : (
        <StoryGraphList
          nodes={view.subgraph.nodes}
          edges={view.subgraph.edges}
          selectedId={epochId}
          preferredOrderIds={view.outlineOrder}
        />
      )}

      {view.pageCount > 1 ? (
        <footer>
          <span>{t("Trang", "Page")} {view.safePage + 1}/{view.pageCount}</span>
          <div>
            <button type="button" disabled={!view.subgraph.hasPrevious} onClick={view.previousPage} aria-label={t("Trang dàn ý trước", "Previous outline page")}>
              <ChevronLeft className="h-4 w-4" /> {t("Trước", "Previous")}
            </button>
            <button type="button" disabled={!view.subgraph.hasNext} onClick={view.nextPage} aria-label={t("Trang dàn ý sau", "Next outline page")}>
              {t("Sau", "Next")} <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </footer>
      ) : null}
    </section>
  );
}
