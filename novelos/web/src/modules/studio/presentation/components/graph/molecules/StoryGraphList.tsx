import { useMemo } from "react";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { storyGraphLaneFor } from "@/modules/studio/presentation/components/storyGraphFlowLayout";
import { kindLabel, nodeBadgeClass, statusLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { currentNodeSkillCount } from "@/modules/studio/domain/story-skill-provenance.mjs";

export function StoryGraphList({
  nodes,
  edges,
  selectedId,
  onSelect,
  preferredOrderIds = [],
}: {
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  selectedId?: string | null;
  onSelect?: (node: StoryGraphNode) => void;
  preferredOrderIds?: string[];
}) {
  const { t } = useUiLanguage();
  const order = useMemo(() => new Map(preferredOrderIds.map((id, index) => [id, index])), [preferredOrderIds]);
  const sorted = useMemo(() => [...nodes].sort((a, b) => {
    const ai = order.get(a.id);
    const bi = order.get(b.id);
    if (ai != null || bi != null) return (ai ?? Number.MAX_SAFE_INTEGER) - (bi ?? Number.MAX_SAFE_INTEGER);
    return storyGraphLaneFor(a.kind) - storyGraphLaneFor(b.kind) || a.id.localeCompare(b.id, "vi");
  }), [nodes, order]);
  const degree = useMemo(() => {
    const map = new Map<string, number>();
    for (const edge of edges) {
      map.set(edge.from, (map.get(edge.from) ?? 0) + 1);
      map.set(edge.to, (map.get(edge.to) ?? 0) + 1);
    }
    return map;
  }, [edges]);

  if (!sorted.length) {
    return <div className="grid min-h-[18rem] place-items-center rounded-md border border-dashed border-border bg-card px-6 text-sm text-muted-foreground">{t("Không có mục nào khớp bộ lọc hiện tại.", "No entries match the current filters.")}</div>;
  }

  return (
    <div className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
      {sorted.map((node) => {
        const isDirty = typeof node.data === "object" && node.data !== null && !Array.isArray(node.data) && node.data.dirty === true;
        const skillCount = currentNodeSkillCount(node);
        return (
        <button
          type="button"
          key={node.id}
          onClick={() => onSelect?.(node)}
          aria-pressed={selectedId === node.id}
          className={`grid w-full gap-2 border-l-2 px-4 py-3 text-left transition-colors sm:grid-cols-[7rem_minmax(0,1fr)_9rem_5rem] sm:items-center ${selectedId === node.id ? "border-l-jade bg-jade/[.09]" : "border-l-transparent hover:bg-secondary"}`}
        >
          <span className={`inline-flex w-fit rounded-md border px-2 py-1 text-[11px] font-semibold uppercase tracking-[.12em] ${nodeBadgeClass(node.kind)}`}>{kindLabel(node.kind, t)}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">{node.label || t("Mục chưa đặt tên", "Untitled entry")}</span>
          </span>
          <span className="flex items-center gap-2 truncate text-xs text-muted-foreground">{statusLabel(node.status, t)}{isDirty ? <span className="rounded-full border border-amber-400/40 px-1.5 py-0.5 text-[10px] text-amber-200">{t("Cần cập nhật", "Needs update")}</span> : null}{skillCount > 0 ? <span className="rounded-full border border-jade/40 px-1.5 py-0.5 text-[10px] text-jade">{t("Kỹ năng AI", "AI skills")} {skillCount}</span> : null}</span>
          <span className="text-right text-[11px] text-muted-foreground">{degree.get(node.id) ?? 0} {t("liên kết", "links")}</span>
        </button>
        );
      })}
    </div>
  );
}
