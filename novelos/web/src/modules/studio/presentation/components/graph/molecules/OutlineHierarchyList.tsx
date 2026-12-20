import { ChevronDown, GitBranch, LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { OutlineRefinementChild } from "@/modules/reviews/domain/review.types";
import type { StoryGraphEdge, StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";
import {
  buildOutlineHierarchyTree,
  outlineStatusCounts,
  selectCurrentRefinementChildren,
  type OutlineHierarchyTreeRow,
} from "@/modules/studio/presentation/utils/outlineHierarchyList.mjs";
import { outlineResolutionLabel } from "@/modules/studio/presentation/components/graph/layout/outlineResolution.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { statusLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";
import { currentNodeSkillCount } from "@/modules/studio/domain/story-skill-provenance.mjs";
import { useOutlineRefinementChildren } from "@/modules/studio/presentation/hooks/useOutlineRefinementChildren";
import {
  SecondaryDrawerButton,
  StudioSecondaryDrawer,
} from "@/modules/studio/presentation/components/StudioSecondaryDrawer";

type OutlineBranchProps = {
  rows: OutlineHierarchyTreeRow[];
  degree: Map<string, number>;
  selectedId?: string | null;
  onSelect?: (node: StoryGraphNode) => void;
  collapsedIds: Set<string>;
  onToggle: (row: OutlineHierarchyTreeRow) => void;
  projectId?: string;
  loadedChildIdsByParent: Record<string, string[]>;
  loadingIds: Set<string>;
  loadErrors: Record<string, string>;
  truncatedParentIds: Set<string>;
  interactive: boolean;
  nested?: boolean;
};

function OutlineBranch(props: OutlineBranchProps) {
  const { rows, nested = false, interactive } = props;
  return (
    <ul
      role={interactive ? (nested ? "group" : "tree") : undefined}
      className={nested ? "ml-2 grid min-w-0 gap-1.5 border-l-2 border-jade/35 pl-2 sm:ml-7 sm:pl-4" : "grid min-w-0 gap-2.5"}
    >
      {rows.map((row) => <OutlineBranchRow key={row.node.id} row={row} {...props} nested />)}
    </ul>
  );
}

function OutlineBranchRow({ row, ...props }: OutlineBranchProps & { row: OutlineHierarchyTreeRow }) {
  const { t } = useUiLanguage();
  const {
    degree, selectedId, onSelect, collapsedIds, onToggle, projectId,
    loadedChildIdsByParent, loadingIds, loadErrors, truncatedParentIds,
    interactive,
  } = props;
  const expanded = !collapsedIds.has(row.node.id);
  const loadedChildIds = loadedChildIdsByParent[row.node.id];
  const visibleChildren = projectId
    ? loadedChildIds
      ? row.children.filter((child) => loadedChildIds.includes(child.node.id))
      : []
    : row.children;

  return (
    <li
      role={interactive ? "treeitem" : undefined}
      aria-level={interactive ? row.level : undefined}
      aria-expanded={interactive && row.hasChildren ? expanded : undefined}
      className={row.hasChildren ? "min-w-0 pb-2" : "min-w-0"}
    >
      {interactive ? (
        <div className="mb-1.5 flex min-w-0 items-stretch gap-1.5">
          {row.hasChildren ? (
            <button
              type="button"
              onClick={() => onToggle(row)}
              aria-label={expanded ? t("Thu gọn nhánh", "Collapse branch") : t("Mở nhánh", "Expand branch")}
              aria-expanded={expanded}
              disabled={loadingIds.has(row.node.id)}
              className="grid w-8 shrink-0 place-items-center rounded-sm border border-border bg-background/70 text-muted-foreground transition-colors hover:border-jade/45 hover:bg-jade/10 hover:text-jade disabled:opacity-50"
            >
              {loadingIds.has(row.node.id)
                ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                : <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "" : "-rotate-90"}`} />}
            </button>
          ) : <span className="w-8 shrink-0" aria-hidden="true" />}
          <button
            type="button"
            onClick={() => onSelect?.(row.node)}
            aria-pressed={selectedId === row.node.id}
            className={`grid min-w-0 flex-1 gap-1 rounded-sm border px-3 py-2 text-left transition-colors sm:grid-cols-[7.5rem_minmax(0,1fr)_7rem_4rem] sm:items-center ${
              selectedId === row.node.id
                ? "outline-hierarchy-selected border-jade/70 bg-jade/[.11]"
                : row.contextOnly
                  ? "border-border/80 bg-muted/55 opacity-70 hover:opacity-100"
                  : "border-border bg-background/65 hover:border-jade/35 hover:bg-jade/[.045]"
            }`}
          >
            <OutlineRowContent row={row} degree={degree} />
          </button>
        </div>
      ) : (
        <div className={`mb-1.5 grid w-full gap-1 rounded-sm border px-3 py-2 text-left sm:grid-cols-[7.5rem_minmax(0,1fr)_7rem_4rem] sm:items-center ${row.contextOnly ? "border-border bg-muted opacity-70" : "border-border bg-background/65"}`}>
          <OutlineRowContent row={row} degree={degree} />
        </div>
      )}
      {loadErrors[row.node.id] ? <p role="alert" className="mb-2 ml-2 text-xs text-destructive">{loadErrors[row.node.id]}</p> : null}
      {truncatedParentIds.has(row.node.id) && expanded ? <p role="status" className="mb-2 ml-2 text-xs text-amber-ink">{t("Đang hiện 200 cục con đầu tiên; còn cục con khác chưa tải.", "Showing the first 200 child units; more are available.")}</p> : null}
      {row.hasChildren && expanded && loadedChildIds && !visibleChildren.length && !loadingIds.has(row.node.id) && !loadErrors[row.node.id] ? (
        <p className="mb-2 ml-2 text-xs text-muted-foreground">{t("Không có cục con nào khớp bộ lọc hiện tại.", "No child units match the current filters.")}</p>
      ) : null}
      {visibleChildren.length && expanded ? (
        <OutlineBranch {...props} rows={visibleChildren} nested />
      ) : null}
    </li>
  );
}
export function OutlineHierarchyList({
  graph,
  nodes,
  selectedId,
  onSelect,
  projectId,
  interactive = true,
  headerAction,
}: {
  graph: StoryGraphView;
  nodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  selectedId?: string | null;
  onSelect?: (node: StoryGraphNode) => void;
  projectId?: string;
  interactive?: boolean;
  headerAction?: ReactNode;
}) {
  const { t } = useUiLanguage();
  const loadRefinementChildren = useOutlineRefinementChildren();
  const [statusFilters, setStatusFilters] = useState<Set<OutlineStatusFilter>>(() => new Set(["current"]));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => projectId ? outlineExpandableIds(graph) : new Set());
  const [loadedChildIdsByParent, setLoadedChildIdsByParent] = useState<Record<string, string[]>>({});
  const [extraNodes, setExtraNodes] = useState<StoryGraphNode[]>([]);
  const [loadingIds, setLoadingIds] = useState<Set<string>>(() => new Set());
  const [loadErrors, setLoadErrors] = useState<Record<string, string>>({});
  const [truncatedParentIds, setTruncatedParentIds] = useState<Set<string>>(() => new Set());
  const loadGenerationRef = useRef(0);
  const baseOutlineNodes = useMemo(() => nodes.filter((node) => node.kind === "outline"), [nodes]);
  const baseOutlineSignature = baseOutlineNodes.map((node) => node.id).join("\u0000");

  useEffect(() => {
    loadGenerationRef.current += 1;
    setCollapsedIds(projectId ? outlineExpandableIds(graph) : new Set());
    setLoadedChildIdsByParent({});
    setExtraNodes([]);
    setLoadingIds(new Set());
    setLoadErrors({});
    setTruncatedParentIds(new Set());
  }, [projectId, graph.snapshotId, graph.contentHash, baseOutlineSignature]);

  const outlineGraph = useMemo(() => {
    const lazyEdges = Object.entries(loadedChildIdsByParent).flatMap(([parentId, childIds]) =>
      childIds.map((childId) => ({
        id: `cloud-outline-lazy-refinement:${encodeURIComponent(parentId)}:${encodeURIComponent(childId)}`,
        kind: "outline_refines_parent",
        from: childId,
        to: parentId,
        scope: "outline",
        role: "semantic-refinement",
      })),
    );
    const existingEdgeIds = new Set(graph.edges.map((edge) => edge.id));
    return {
      ...graph,
      nodes: [...graph.nodes, ...extraNodes.filter((node) => !graph.nodes.some((existing) => existing.id === node.id))],
      edges: [...graph.edges, ...lazyEdges.filter((edge) => !existingEdgeIds.has(edge.id))],
    };
  }, [extraNodes, graph, loadedChildIdsByParent]);
  const outlineNodes = useMemo(
    () => [...baseOutlineNodes, ...extraNodes.filter((node) => !baseOutlineNodes.some((existing) => existing.id === node.id))],
    [baseOutlineNodes, extraNodes],
  );
  const tree = useMemo(
    () => buildOutlineHierarchyTree(
      outlineGraph,
      outlineNodes,
      [...statusFilters],
      projectId ? outlineExpandableIds(outlineGraph) : new Set(),
      { lazy: Boolean(projectId), loadedChildIdsByParent },
    ),
    [loadedChildIdsByParent, outlineGraph, outlineNodes, projectId, statusFilters],
  );
  const statusCounts = useMemo(() => outlineStatusCounts(outlineNodes), [outlineNodes]);
  const degree = useMemo(() => {
    const map = new Map<string, number>();
    for (const edge of outlineGraph.edges) {
      map.set(edge.from, (map.get(edge.from) ?? 0) + 1);
      map.set(edge.to, (map.get(edge.to) ?? 0) + 1);
    }
    return map;
  }, [outlineGraph.edges]);

  const toggleOutlineBranch = async (row: OutlineHierarchyTreeRow) => {
    const nodeId = row.node.id;
    if (!collapsedIds.has(nodeId)) {
      setCollapsedIds((current) => new Set(current).add(nodeId));
      return;
    }
    if (Object.prototype.hasOwnProperty.call(loadedChildIdsByParent, nodeId)) {
      setCollapsedIds((current) => {
        const next = new Set(current);
        next.delete(nodeId);
        return next;
      });
      return;
    }

    const resolveFromLocalGraph = () => {
      const localIds = row.children.map((child) => child.node.id);
      setLoadedChildIdsByParent((current) => ({ ...current, [nodeId]: localIds }));
      setCollapsedIds((current) => {
        const next = new Set(current);
        next.delete(nodeId);
        return next;
      });
    };
    if (!projectId) {
      resolveFromLocalGraph();
      return;
    }

    const parentDocumentId = outlineNodeDocumentId(row.node);
    const parentVersionId = outlineNodeVersionId(row.node);
    const parentStableId = outlineNodeStableId(row.node);
    if (!parentDocumentId || !parentVersionId || !parentStableId) {
      resolveFromLocalGraph();
      return;
    }

    const loadGeneration = loadGenerationRef.current;
    setLoadingIds((current) => new Set(current).add(nodeId));
    setLoadErrors((current) => { const next = { ...current }; delete next[nodeId]; return next; });
    try {
      const result = await loadRefinementChildren(
        projectId,
        parentDocumentId,
        parentVersionId,
        parentStableId,
        false,
      );
      if (loadGeneration !== loadGenerationRef.current) return;
      const candidates = [...outlineNodes, ...extraNodes];
      const fetchedNodes = result.children.map((child) => resolveOutlineChildNode(child, candidates));
      // This query is scoped to the exact current parent version. The cached
      // graph may still contain historical APPROVED edges and older owners:
      // merging those nodes resurrects duplicate L2 branches on expansion.
      const directNodes = selectCurrentRefinementChildren(candidates, fetchedNodes);
      setExtraNodes((current) => uniqueNodes([...current, ...directNodes.filter((node) => !candidates.some((candidate) => candidate.id === node.id))]));
      setLoadedChildIdsByParent((current) => ({ ...current, [nodeId]: directNodes.map((child) => child.id) }));
      setTruncatedParentIds((current) => {
        const next = new Set(current);
        if (result.truncated) next.add(nodeId);
        else next.delete(nodeId);
        return next;
      });
      setCollapsedIds((current) => {
        const next = new Set(current);
        next.delete(nodeId);
        return next;
      });
    } catch {
      if (loadGeneration !== loadGenerationRef.current) return;
      setLoadErrors((current) => ({
        ...current,
        [nodeId]: t("Không tải được các cục con. Hãy thử lại.", "Could not load child units. Try again."),
      }));
    } finally {
      if (loadGeneration === loadGenerationRef.current) {
        setLoadingIds((current) => {
          const next = new Set(current);
          next.delete(nodeId);
          return next;
        });
      }
    }
  };

  const toggleStatusFilter = (filter: OutlineStatusFilter) => {
    setStatusFilters((current) => {
      const next = new Set(current);
      if (next.has(filter)) next.delete(filter);
      else next.add(filter);
      return next;
    });
  };

  const isDefaultStatusFilter = statusFilters.size === 1 && statusFilters.has("current");

  return (
    <section className="min-w-0 max-w-full overflow-x-clip rounded-sm border border-border bg-card shadow-[0_18px_60px_rgba(0,0,0,.12)]">
      <header className="flex min-w-0 items-center justify-between gap-2 border-b border-border bg-background/55 px-3 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 text-[11px] font-semibold uppercase tracking-[.14em] text-muted-foreground">
          <GitBranch className="h-3.5 w-3.5 shrink-0 text-jade" />
          <span className="truncate sm:hidden">{t("Mạch dàn ý", "Outline")}</span>
          <span className="hidden truncate sm:inline">{t("Mạch phân nhánh đề cương", "Outline hierarchy")}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {headerAction}
          <SecondaryDrawerButton
            label={t("Bộ lọc", "Filters")}
            activeCount={isDefaultStatusFilter ? 0 : statusFilters.size}
            onClick={() => setFiltersOpen(true)}
          />
        </div>
      </header>
      <StudioSecondaryDrawer
        open={filtersOpen}
        title={t("Bộ lọc dàn ý", "Outline filters")}
        subtitle={t(
          "Chọn trạng thái cục dàn ý muốn hiện. Mặc định chỉ hiện cục hiện hành.",
          "Choose which outline-unit statuses to show. By default only current units are shown.",
        )}
        onClose={() => setFiltersOpen(false)}
      >
        <fieldset className="grid min-w-0 gap-2">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">
            {t("Lọc trạng thái dàn ý", "Filter outline status")}
          </legend>
          <div className="flex min-w-0 flex-wrap gap-2">
            {OUTLINE_STATUS_FILTERS.map(({ id, labelVi, labelEn }) => (
              <button
                key={id}
                type="button"
                aria-pressed={statusFilters.has(id)}
                onClick={() => toggleStatusFilter(id)}
                className={`min-h-11 max-w-full break-words rounded-md border px-3 py-2 text-left text-sm transition-colors ${statusFilters.has(id)
                  ? "border-jade/45 bg-jade/10 text-jade"
                  : "border-border bg-background/60 text-muted-foreground hover:text-foreground"}`}
              >
                {t(labelVi, labelEn)}{" "}
                <span className="ml-1 font-mono tabular-nums opacity-70">{statusCounts[id]}</span>
              </button>
            ))}
          </div>
          {!isDefaultStatusFilter ? (
            <button
              type="button"
              onClick={() => setStatusFilters(new Set(["current"]))}
              className="mt-1 min-h-11 w-fit rounded-md border border-border px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent"
            >
              {t("Đặt lại: chỉ hiện hành", "Reset: current only")}
            </button>
          ) : null}
        </fieldset>
      </StudioSecondaryDrawer>
      <div className="outline-hierarchy-canvas min-w-0 overflow-x-clip p-2 sm:p-3">
        {tree.length ? (
          <OutlineBranch
            rows={tree}
            degree={degree}
            selectedId={selectedId}
            onSelect={onSelect}
            collapsedIds={collapsedIds}
            onToggle={(row) => void toggleOutlineBranch(row)}
            projectId={projectId}
            loadedChildIdsByParent={loadedChildIdsByParent}
            loadingIds={loadingIds}
            loadErrors={loadErrors}
            truncatedParentIds={truncatedParentIds}
            interactive={interactive}
          />
        ) : (
          <div className="grid min-h-[12rem] place-items-center rounded-sm border border-dashed border-border bg-background/70 px-6 text-sm text-muted-foreground">
            {t("Không có dàn ý thuộc trạng thái đang chọn.", "No outlines match the selected statuses.")}
          </div>
        )}
      </div>
    </section>
  );
}
type OutlineStatusFilter = "current" | "pending" | "superseded" | "rejected";

function outlineExpandableIds(graph: StoryGraphView): Set<string> {
  const ids = new Set<string>();
  for (const edge of graph.edges ?? []) {
    if (edge.kind === "refines_to") ids.add(edge.from);
    if (edge.kind === "outline_refines_parent") ids.add(edge.to);
    if (edge.kind === "outline_parent") ids.add(edge.to);
  }
  for (const [parentId, childIds] of Object.entries(graph.linkedLists?.outlineHierarchy?.childrenByParent ?? {})) {
    if (childIds.length) ids.add(parentId);
  }
  for (const group of graph.linkedLists?.outline ?? []) {
    if (group.parentId && group.nodeIds?.length) ids.add(group.parentId);
  }
  // A bounded root-only Graph page has no child edges yet. Existing lazy
  // refinement endpoints can resolve them from the exact owner/version.
  for (const node of graph.nodes ?? []) {
    if (node.kind === "outline" && outlineNodeDocumentId(node)
      && outlineNodeVersionId(node) && outlineNodeStableId(node)) ids.add(node.id);
  }
  return ids;
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function outlineNodeData(node: StoryGraphNode): Record<string, unknown> {
  const data = node.data;
  return data && typeof data === "object" && !Array.isArray(data)
    ? data as Record<string, unknown>
    : {};
}

function outlineNodeDocumentId(node: StoryGraphNode): string | null {
  const data = outlineNodeData(node);
  return firstString(data.documentId, data.targetDocumentId, node.provenance?.documentId);
}

function outlineNodeVersionId(node: StoryGraphNode): string | null {
  const data = outlineNodeData(node);
  return firstString(data.versionId, node.provenance?.versionId, node.provenance?.sourceVersionId);
}

function outlineNodeStableId(node: StoryGraphNode): string | null {
  const data = outlineNodeData(node);
  return firstString(data.stableId, node.provenance?.outlineUnitStableId);
}

function resolveOutlineChildNode(
  child: OutlineRefinementChild,
  candidates: StoryGraphNode[],
): StoryGraphNode {
  const existing = candidates.find((node) =>
    node.kind === "outline" &&
    outlineNodeDocumentId(node) === child.child_document_id &&
    outlineNodeVersionId(node) === child.child_version_id &&
    outlineNodeStableId(node) === child.child_stable_id,
  );
  if (existing) return existing;
  const stableId = child.child_stable_id;
  const documentId = child.child_document_id;
  const versionId = child.child_version_id;
  const unit = child.outlineUnit ?? {};
  return {
    id: `cloud-outline-refinement:${encodeURIComponent(documentId)}:${encodeURIComponent(versionId)}:${encodeURIComponent(stableId)}`,
    kind: "outline",
    subtype: String(unit.type ?? "outline"),
    label: child.title,
    status: child.reviewStatus ?? child.status,
    provenance: {
      source: "cloud-outline-refinement-edge",
      documentId,
      versionId,
      reviewId: child.review_id,
    },
    data: {
      ...unit,
      stableId,
      documentId,
      targetDocumentId: documentId,
      versionId,
      resolutionLevel: child.child_resolution_level,
      refinesFrom: unit.refinesFrom ?? {
        outlineId: child.parent_document_id,
        sourceVersionId: child.parent_version_id,
        stableId: child.parent_stable_id,
      },
    },
  } as StoryGraphNode;
}

function uniqueNodes(nodes: StoryGraphNode[]): StoryGraphNode[] {
  return [...new Map(nodes.map((node) => [node.id, node])).values()];
}

const OUTLINE_STATUS_FILTERS: Array<{ id: OutlineStatusFilter; labelVi: string; labelEn: string }> = [
  { id: "current", labelVi: "Hiện hành", labelEn: "Current" },
  { id: "pending", labelVi: "Chờ duyệt", labelEn: "Pending" },
  { id: "superseded", labelVi: "Bị thay thế", labelEn: "Superseded" },
  { id: "rejected", labelVi: "Bị từ chối", labelEn: "Rejected" },
];

function OutlineRowContent({ row, degree }: { row: OutlineHierarchyTreeRow; degree: Map<string, number> }) {
  const { language, t } = useUiLanguage();
  const skillCount = currentNodeSkillCount(row.node);
  return (
    <>
      <span className="flex flex-wrap gap-1.5">
        <span className="inline-flex w-fit rounded-sm border border-jade/35 bg-jade/10 px-2 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[.1em] text-jade">
          {outlineResolutionLabel(row.node, language)}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block truncate font-serif text-[15px] font-semibold leading-5 text-foreground">{row.node.label || t("Cục chưa đặt tên", "Untitled unit")}</span>
        <span className="mt-0.5 block truncate text-[10px] uppercase tracking-[.08em] text-muted-foreground">{row.node.subtype ? localizeUiEnum(row.node.subtype, t) : t("Cục dàn ý", "Outline unit")}</span>
        {skillCount > 0 ? <span className="mt-1 inline-flex rounded-full border border-jade/40 px-1.5 py-0.5 text-[10px] text-jade">{t("Kỹ năng AI", "AI skills")} {skillCount}</span> : null}
        {row.contextOnly ? <span className="mt-1 block text-[11px] text-amber-ink">{t("Cục cha được giữ lại để đọc đúng tầng", "Parent unit kept to preserve hierarchy")}</span> : null}
      </span>
      <span className="w-fit truncate rounded-sm border border-border bg-background/65 px-2 py-1 text-[10px] uppercase tracking-[.08em] text-muted-foreground">{row.node.status ? statusLabel(row.node.status, t) : "—"}</span>
      <span className="text-left font-mono text-[11px] text-muted-foreground sm:text-right">{degree.get(row.node.id) ?? 0} {t("liên kết", "links")}</span>
    </>
  );
}
