import { ExternalLink, Flag, GitBranch, Sparkles, Waypoints } from "lucide-react";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type {
  WorldHistoryCapability,
  WorldHistoryEpoch,
  WorldHistoryTier,
} from "@/modules/studio/presentation/utils/worldHistoryProjection.mjs";
import { WorldEpochOutlineGraph } from "@/modules/studio/presentation/components/world-history/WorldEpochOutlineGraph";
import { useUiLanguage } from "@/shared/i18n/ui-language";

function readableStatus(status: string, t: (vietnamese: string, english: string) => string) {
  const labels: Record<string, readonly [string, string]> = {
    CURRENT: ["Hiện tại", "Current"],
    LOCKED: ["Đã khóa canon", "Canon locked"],
    LOCKED_RELATION: ["Đã khóa quan hệ", "Relation locked"],
    LOCKED_DIRECTION: ["Đã khóa định hướng", "Direction locked"],
  };
  return labels[status] ? t(...labels[status]) : status.toLocaleLowerCase("vi").replaceAll("_", " ");
}

export function WorldHistoryDetail({
  epoch,
  tier,
  capabilities,
  graphNodes,
  graphEdges,
  onOpenSource,
}: {
  epoch: WorldHistoryEpoch;
  tier: WorldHistoryTier | null;
  capabilities: WorldHistoryCapability[];
  graphNodes: StoryGraphNode[];
  graphEdges: StoryGraphEdge[];
  onOpenSource: (path: string) => void;
}) {
  const { t } = useUiLanguage();
  return (
    <article key={epoch.id} className="world-history-detail world-history-reveal">
      <header className="world-history-detail-header">
        <div>
          <div className="world-history-kicker">
            <span>{t("Đại kỷ nguyên", "Epoch")} {epoch.order ?? "—"}</span>
            <span data-current={epoch.status.toUpperCase() === "CURRENT"}>{readableStatus(epoch.status, t)}</span>
          </div>
          <h2>{epoch.label}</h2>
          <p>{epoch.summary || t("Kỷ nguyên này chưa có tóm tắt trong dữ liệu đồ thị.", "This epoch has no summary in the graph data.")}</p>
        </div>
        {epoch.ownerSource ? (
          <button type="button" onClick={() => onOpenSource(epoch.ownerSource)} className="world-history-source-button">
            <ExternalLink className="h-4 w-4" /> {t("Mở nguồn canon", "Open canon source")}
          </button>
        ) : null}
      </header>

      <div className="world-history-context-grid">
        <section>
          <span className="world-history-section-label"><Waypoints className="h-4 w-4" /> {t("Cấp thế giới", "World tier")}</span>
          <strong>{tier?.label ?? t("Chưa nối cấp thế giới", "No world tier linked")}</strong>
          <p>{tier?.summary || t("Thêm cạnh epoch_operates_at_tier để định vị kỷ nguyên trong hệ chiều không gian.", "Add an epoch_operates_at_tier edge to place the epoch in the dimensional system.")}</p>
        </section>
        <section>
          <span className="world-history-section-label"><GitBranch className="h-4 w-4" /> {t("Liên kết sáng tác", "Writing links")}</span>
          <strong>{epoch.outlines.length} {t("dàn ý thuộc kỷ nguyên", "epoch outlines")}</strong>
          <p>{epoch.events.length} {t("sự kiện lịch sử được neo trực tiếp vào mốc này.", "historical events are anchored directly to this milestone.")}</p>
        </section>
      </div>

      <section className="world-history-section">
        <div className="world-history-section-heading">
          <span><Flag className="h-4 w-4" /> {t("Sự kiện định hình", "Defining events")}</span>
          <small>{epoch.events.length} {t("sự kiện", "events")}</small>
        </div>
        {epoch.events.length ? (
          <div className="world-event-grid">
            {epoch.events.map((event) => (
              <div key={event.id} className="world-event-card">
                <strong>{event.label}</strong>
                <p>{event.summary || t("Chưa có tóm tắt sự kiện.", "No event summary yet.")}</p>
              </div>
            ))}
          </div>
        ) : <p className="world-history-muted">{t("Chưa có sự kiện thế giới nào được nối với kỷ nguyên này.", "No world event is linked to this epoch.")}</p>}
      </section>

      {capabilities.length ? (
        <section className="world-history-section">
          <div className="world-history-section-heading">
            <span><Sparkles className="h-4 w-4" /> {t("Kỹ thuật vượt tầng", "Cross-tier capabilities")}</span>
            <small>{capabilities.length} {t("năng lực", "capabilities")}</small>
          </div>
          <div className="world-capability-list">
            {capabilities.map((capability) => (
              <div key={capability.id}>
                <strong>{capability.label}</strong>
                <p>{capability.summary || t("Chưa có diễn giải cơ chế.", "No mechanism description yet.")}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {epoch.outlines.length ? (
        <WorldEpochOutlineGraph
          nodes={graphNodes}
          edges={graphEdges}
          epochId={epoch.id}
          totalOutlines={epoch.outlines.length}
        />
      ) : <p className="world-history-muted world-history-section">{t("Không có dàn ý nào được neo vào kỷ nguyên này.", "No outlines are anchored to this epoch.")}</p>}

      <footer>{t("Nút đồ thị", "Graph node")} · {epoch.id}</footer>
    </article>
  );
}
