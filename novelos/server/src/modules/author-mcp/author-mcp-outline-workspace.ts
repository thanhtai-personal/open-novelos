import { buildAuthorOutlineGraphProjection } from '@server/root/modules/author-mcp/author-mcp-outline-graph-projection';
import {
  deriveOutlineNextAction,
  deriveOutlinePresentation,
} from '@server/root/modules/author-mcp/author-mcp-outline-presentation';
import { OUTLINE_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-outline-workspace-runtime';
import { AUTHOR_WORKSPACE_RESOURCE_URIS } from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';
import {
  buildWorkspaceDocument,
  renderWorkspaceUtilityDisclosure,
} from '@server/root/modules/author-mcp/author-mcp-workspace-ui';

export {
  deriveOutlineNextAction,
  deriveOutlinePresentation,
} from '@server/root/modules/author-mcp/author-mcp-outline-presentation';

export const OUTLINE_WORKSPACE_RESOURCE_URI =
  AUTHOR_WORKSPACE_RESOURCE_URIS.outline;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function outlineUnits(
  outline: Record<string, unknown>,
): Record<string, unknown>[] {
  const contentJson = asRecord(outline.contentJson);
  const candidates = [
    outline.outlineUnits,
    outline.units,
    contentJson.outlineUnits,
  ];
  const values = candidates.find(Array.isArray);
  return asArray(values).map(asRecord);
}

export function buildOutlineWorkspaceData(params: {
  outline: unknown;
  graph?: unknown;
  cloudRecords?: unknown[];
  reviewRows?: unknown[];
  children?: unknown;
  validation?: unknown;
  activities: unknown[];
  selectedStableId?: string;
  sufficiency?: unknown;
}) {
  const outline = asRecord(params.outline);
  const graphProjection = buildAuthorOutlineGraphProjection(
    params.graph,
    params.cloudRecords ?? [],
    params.reviewRows ?? [],
  );
  const ownerUnits = outlineUnits(outline);
  const units = graphProjection.units.length
    ? graphProjection.units
    : ownerUnits;
  const defaultUnit =
    units.find((unit) => unit.statusGroup === 'current') ??
    units.find((unit) => unit.statusGroup === 'pending') ??
    units[0] ??
    null;
  const selectedNode = params.selectedStableId
    ? (units.find(
        (unit) =>
          unit.selectionId === params.selectedStableId ||
          unit.graphNodeId === params.selectedStableId ||
          unit.stableId === params.selectedStableId,
      ) ?? null)
    : defaultUnit;
  const sufficiency = asRecord(params.sufficiency);
  const data = {
    outline: Object.keys(outline).length ? outline : null,
    units,
    children: asArray(asRecord(params.children).children),
    validation: Object.keys(asRecord(params.validation)).length
      ? asRecord(params.validation)
      : null,
    activities: params.activities,
    selectedNode,
    selectionMissing: Boolean(params.selectedStableId && !selectedNode),
    sufficiency,
    projection: graphProjection,
    nextAction: deriveOutlineNextAction({
      outline: Object.keys(outline).length ? outline : null,
      sufficiency,
      projectedOutlineCount: graphProjection.counts.current,
      projectedPendingCount: graphProjection.counts.pending,
    }),
  };
  return {
    ...data,
    presentation: deriveOutlinePresentation({
      ...data,
      selectionRequested: Boolean(params.selectedStableId),
    }),
  };
}

const STYLES = `
  body { background:var(--workspace-bg); }
  .workspace-layout-fullscreen { min-height:0; }
  .outline-app { min-height:0; background:var(--workspace-bg); }
  .outline-project { display:flex; gap:10px; align-items:center; }
  .outline-project .workspace-brand-mark { width:28px; height:28px; }
  .outline-project strong, .outline-project span { display:block; }
  .outline-regions { display:grid; grid-template-columns:minmax(260px,320px) minmax(0,1fr); min-height:0; }
  .outline-list-region, .outline-focus-region { min-width:0; padding:16px; }
  .outline-list-region { border-right:1px solid var(--workspace-border); }
  .pane-heading, .outline-focus-heading { display:flex; justify-content:space-between; gap:8px; align-items:center; margin-bottom:12px; }
  .pane-heading h2, .outline-action-card h3 { margin:0; font-size:14px; }
  .outline-search { width:100%; min-height:40px; box-sizing:border-box; margin-bottom:10px; border:1px solid var(--workspace-border); border-radius:8px; padding:8px 10px; background:var(--workspace-surface); color:var(--workspace-text); }
  .outline-filters { display:flex; flex-wrap:wrap; gap:6px; margin:0 0 10px; }
  .outline-history { margin-bottom:10px; color:var(--workspace-muted); font-size:12px; }
  .outline-history[open] > summary { margin-bottom:8px; }
  .outline-filter { min-height:32px; border:1px solid var(--workspace-border); border-radius:7px; padding:4px 8px; background:var(--workspace-raised); color:var(--workspace-muted); font-size:11px; }
  .outline-filter[aria-pressed='true'] { border-color:var(--workspace-accent); background:color-mix(in srgb,var(--workspace-accent) 10%,var(--workspace-raised)); color:var(--workspace-text); }
  .outline-filter-count { margin-left:4px; font-variant-numeric:tabular-nums; opacity:.75; }
  .tree-list, .facts { display:grid; gap:7px; margin:0; padding:0; list-style:none; }
  .tree-list { max-height:640px; overflow:auto; padding-right:2px; }
  .tree-node { width:100%; border:1px solid var(--workspace-border); border-radius:9px; padding:10px; background:var(--workspace-surface); color:var(--workspace-text); text-align:left; }
  .tree-node[aria-current='true'] { border-color:var(--workspace-accent); background:color-mix(in srgb,var(--workspace-accent) 10%,var(--workspace-surface)); }
  .detail-card, .outline-action-card { border:1px solid var(--workspace-border); border-radius:11px; padding:14px; background:var(--workspace-surface); }
  .detail-card h2 { margin:0; font:700 21px/1.3 ui-serif,Georgia,serif; }
  .detail-card p, .muted { color:var(--workspace-muted); }
  .fact { display:grid; grid-template-columns:120px minmax(0,1fr); gap:10px; padding:8px 0; border-bottom:1px solid var(--workspace-border); font-size:12px; }
  .fact span:first-child { color:var(--workspace-muted); }
  .outline-action-card { margin-top:12px; }
  .workspace-primary { width:100%; min-height:44px; margin-top:9px; border:0; border-radius:9px; padding:8px 11px; background:var(--workspace-accent); color:#07130e; font-weight:700; }
  .workspace-primary:disabled { opacity:.55; }
  .outline-back { display:none; min-height:40px; border:0; background:transparent; color:var(--workspace-accent); }
  .workspace-activity-strip { margin-bottom:12px; }
  .workspace-technical-details dl > div { display:grid; grid-template-columns:90px 1fr; gap:8px; padding:5px 10px; }
  .workspace-technical-details dt { color:var(--workspace-muted); }
  .workspace-technical-details dd { margin:0; overflow-wrap:anywhere; }
  @media (min-width:681px) and (max-width:900px) { .outline-regions { grid-template-columns:minmax(220px,34%) minmax(0,66%); } }
  @media (max-width:680px) { .outline-regions { display:block; } .outline-list-region { border-right:0; } .outline-back { display:inline-flex; align-items:center; } }
`;

const UTILITY = renderWorkspaceUtilityDisclosure({
  label: 'Tiện ích',
  refreshLabel: 'Làm mới',
  studioLabel: 'Mở NovelOS Studio',
  studioUrl: '#',
  technicalLabel: 'Thông tin kỹ thuật',
});

const BODY = `
  <main class="outline-app">
    <header class="workspace-toolbar">
      <div class="outline-project"><span class="workspace-brand-mark" aria-hidden="true"></span><div><span class="workspace-eyebrow">NOVELOS · OUTLINE</span><h1 class="workspace-title" id="workspace-project-name">Dàn ý</h1></div></div>
      <div class="workspace-toolbar-actions">${UTILITY}</div>
    </header>
    <section class="workspace-project-header"><div><strong class="workspace-project-name" id="outline-title">Dàn ý hiện tại</strong><span class="workspace-project-detail" id="outline-summary"></span></div><span class="workspace-project-status" id="outline-status"></span></section>
    <div class="outline-regions" id="outline-content" data-compact-view="list" aria-busy="true">
      <aside class="outline-list-region" data-compact-region="list" tabindex="-1">
        <div class="pane-heading"><h2>Cây dàn ý</h2><span id="outline-unit-count"></span></div>
        <label class="workspace-sr-only" for="outline-search">Tìm trong dàn ý</label><input class="outline-search" id="outline-search" type="search" placeholder="Tìm trong dàn ý">
        <div class="outline-filters" id="outline-filters" aria-label="Lọc trạng thái dàn ý"><button class="outline-filter" type="button" data-outline-filter="current" aria-pressed="true">Hiện hành <span class="outline-filter-count" data-outline-count="current">0</span></button><button class="outline-filter" type="button" data-outline-filter="pending" aria-pressed="false">Chờ duyệt <span class="outline-filter-count" data-outline-count="pending">0</span></button></div>
        <details class="outline-history" id="outline-history"><summary>Lịch sử</summary><div class="outline-filters"><button class="outline-filter" type="button" data-outline-filter="superseded" aria-pressed="false">Bị thay thế <span class="outline-filter-count" data-outline-count="superseded">0</span></button><button class="outline-filter" type="button" data-outline-filter="rejected" aria-pressed="false">Bị từ chối <span class="outline-filter-count" data-outline-count="rejected">0</span></button></div></details>
        <div id="outline-tree"></div>
      </aside>
      <section class="outline-focus-region" data-compact-region="focus" tabindex="-1">
        <div class="outline-focus-heading"><button class="outline-back" id="outline-back" type="button">← Quay lại dàn ý</button></div>
        <section class="workspace-activity-strip" id="outline-activity" hidden aria-live="polite"><span class="workspace-activity-status" id="outline-activity-status"></span><div><strong id="outline-activity-title"></strong><span id="outline-activity-detail"></span></div></section>
        <div id="outline-detail"></div>
        <section class="outline-action-card" id="outline-action-card"><span class="workspace-eyebrow">BƯỚC TIẾP THEO</span><h3 id="outline-next-title">Đang xác định…</h3><p class="muted" id="outline-next-reason"></p><button class="workspace-primary" id="outline-primary" type="button">Tiếp tục</button></section>
      </section>
    </div>
  </main>
`;

export const OUTLINE_WORKSPACE_HTML = buildWorkspaceDocument({
  title: 'NovelOS Outline Workspace',
  bodyHtml: BODY,
  runtime: OUTLINE_WORKSPACE_RUNTIME,
  lang: 'vi',
  layout: 'fullscreen',
  styles: STYLES,
});
