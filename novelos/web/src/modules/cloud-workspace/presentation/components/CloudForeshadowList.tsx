import { GitBranch } from "lucide-react";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";

export function CloudForeshadowList({
  nodes,
  edges,
  selectedId,
  onSelect,
  loading = false,
}: {
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  selectedId: string | null;
  onSelect: (node: StoryGraphNode) => void;
  loading?: boolean;
}) {
  const { t } = useUiLanguage();
  const foreshadows = nodes.filter((node) => node.kind === "foreshadow")
    .sort((left, right) => left.label.localeCompare(right.label, "vi") || left.id.localeCompare(right.id));

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card" aria-label={t("Danh sách phục bút", "Foreshadowing list")}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t("Phục bút đang theo dõi", "Foreshadowing in play")}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Chọn một phục bút để xem nội dung và liên kết nhân quả.", "Select a foreshadowing entry to inspect its details and causal links.")}
          </p>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">{loading ? t("Đang tải…", "Loading…") : `${foreshadows.length} ${t("phục bút", "entries")}`}</span>
      </header>
      {loading && !foreshadows.length ? (
        <p role="status" className="px-4 py-7 text-sm text-muted-foreground">
          {t("Đang tải phục bút…", "Loading foreshadowing…")}
        </p>
      ) : foreshadows.length ? (
        <ul className="divide-y divide-border">
          {foreshadows.map((node) => {
            const sourceRef = node.data && typeof node.data === "object" && !Array.isArray(node.data)
              && typeof node.data.sourceRef === "string" ? node.data.sourceRef : null;
            const linkCount = edges.filter((edge) => edge.from === node.id || edge.to === node.id).length;
            return <li key={node.id}>
              <button
                type="button"
                onClick={() => onSelect(node)}
                aria-pressed={selectedId === node.id}
                className={`flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${selectedId === node.id ? "bg-jade/10" : ""}`}
              >
                <GitBranch className="h-4 w-4 shrink-0 text-jade" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{node.label || t("Phục bút chưa đặt tên", "Untitled foreshadowing")}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {node.status ? localizeUiEnum(node.status, t) : t("Chưa có trạng thái", "No status")}
                    {" · "}{linkCount} {t("liên kết", "links")}
                  </span>
                  {sourceRef && <span className="block truncate text-[11px] text-muted-foreground" title={sourceRef}>{sourceRef}</span>}
                </span>
              </button>
            </li>;
          })}
        </ul>
      ) : (
        <p className="px-4 py-7 text-sm text-muted-foreground">
          {t("Chưa có phục bút nào được ghi nhận. Thêm phục bút đầu tiên bằng nút ở trên.", "No foreshadowing recorded yet. Add the first entry with the button above.")}
        </p>
      )}
    </section>
  );
}
