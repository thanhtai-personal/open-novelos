import {
  deriveReviewPresentation,
  type ReviewPresentation,
  type ReviewPresentationMode,
} from '@server/root/modules/author-mcp/author-mcp-review-presentation';
import { REVIEW_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-review-workspace-runtime';
import { AUTHOR_WORKSPACE_RESOURCE_URIS } from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';
import {
  buildWorkspaceDocument,
  renderWorkspaceDialog,
  renderWorkspaceUtilityDisclosure,
} from '@server/root/modules/author-mcp/author-mcp-workspace-ui';

export {
  deriveReviewPresentation,
  type ReviewPresentation,
  type ReviewPresentationMode,
};

export const REVIEW_WORKSPACE_RESOURCE_URI =
  AUTHOR_WORKSPACE_RESOURCE_URIS.review;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function boundedText(value: unknown, maxChars = 6000): string {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (text.length <= maxChars) return text;
  const head = Math.max(0, Math.floor(maxChars * 0.72));
  const tail = Math.max(0, maxChars - head - 3);
  return `${text.slice(0, head).trimEnd()}\n…\n${text.slice(-tail).trimStart()}`;
}

function reviewLabel(value: Record<string, unknown>): string {
  const type =
    typeof value.reviewType === 'string' ? value.reviewType.toUpperCase() : '';
  if (type.includes('OUTLINE')) return 'Dàn ý';
  if (type.includes('CHAPTER')) return 'Chương';
  if (type.includes('CANON')) return 'Canon';
  return 'Tài liệu';
}

export function buildReviewWorkspaceData(params: {
  pendingReviews: unknown;
  selectedEvidence?: unknown;
  selectedReviewId?: string;
  activities: unknown[];
  grants?: unknown;
}) {
  const queue = array(record(params.pendingReviews).reviews).map(record);
  const selectedReviewId = params.selectedReviewId;
  const selectedSummary =
    queue.find((item) => item.reviewId === selectedReviewId) ?? null;
  const evidenceRecord = record(params.selectedEvidence);
  const evidence =
    selectedReviewId &&
    evidenceRecord.reviewId === selectedReviewId &&
    Object.keys(evidenceRecord).length
      ? evidenceRecord
      : null;
  const expectedBaseVersionId =
    evidence && typeof evidence.expectedBaseVersionId === 'string'
      ? evidence.expectedBaseVersionId
      : evidence?.expectedBaseVersionId === null
        ? null
        : selectedSummary &&
            typeof selectedSummary.expectedBaseVersionId === 'string'
          ? selectedSummary.expectedBaseVersionId
          : selectedSummary?.expectedBaseVersionId === null
            ? null
            : undefined;
  const currentActiveVersionId =
    evidence && typeof evidence.currentActiveVersionId === 'string'
      ? evidence.currentActiveVersionId
      : evidence?.currentActiveVersionId === null
        ? null
        : selectedSummary &&
            typeof selectedSummary.currentActiveVersionId === 'string'
          ? selectedSummary.currentActiveVersionId
          : selectedSummary?.currentActiveVersionId === null
            ? null
            : undefined;
  const stale =
    selectedSummary?.stale === true ||
    (expectedBaseVersionId !== undefined &&
      currentActiveVersionId !== undefined &&
      expectedBaseVersionId !== currentActiveVersionId);
  const proposedContentMd = evidence
    ? boundedText(evidence.proposedContentMd)
    : '';
  const data = {
    queue,
    selectedReviewId: selectedReviewId ?? null,
    selectedSummary,
    evidence: evidence
      ? {
          ...evidence,
          proposedContentMd: undefined,
          proposedExcerpt: proposedContentMd,
          proposedExcerptTruncated:
            typeof evidence.proposedContentMd === 'string' &&
            evidence.proposedContentMd.trim().length > proposedContentMd.length,
        }
      : null,
    expectedBaseVersionId: expectedBaseVersionId ?? null,
    currentActiveVersionId: currentActiveVersionId ?? null,
    stale,
    selectionMissing: Boolean(params.selectedReviewId && !selectedSummary),
    typeLabel: selectedSummary ? reviewLabel(selectedSummary) : null,
    activities: params.activities,
    grants: record(params.grants),
  };
  return { ...data, presentation: deriveReviewPresentation(data) };
}

const STYLES = `
  body { background:var(--workspace-bg); }
  .workspace-layout-fullscreen { min-height:0; }
  .review-app { min-height:0; }
  .review-app { background:var(--workspace-bg); }
  .review-brand { display:flex; gap:10px; align-items:center; }
  .review-brand .workspace-brand-mark { width:28px; height:28px; }
  .review-regions { display:grid; grid-template-columns:minmax(245px,310px) minmax(0,1fr); min-height:0; }
  .review-list-region,.review-focus-region { min-width:0; padding:16px; }
  .review-list-region { border-right:1px solid var(--workspace-border); }
  .pane-heading { display:flex; justify-content:space-between; gap:10px; align-items:center; margin-bottom:10px; }
  .pane-heading h2 { margin:0; font-size:14px; }
  .review-list { display:grid; gap:7px; margin:0; padding:0; list-style:none; }
  .review-row { width:100%; border:1px solid var(--workspace-border); border-radius:9px; padding:10px; background:var(--workspace-surface); color:var(--workspace-text); text-align:left; }
  .review-row[aria-current='true'] { border-color:var(--workspace-accent); background:color-mix(in srgb,var(--workspace-accent) 9%,var(--workspace-surface)); }
  .review-row strong,.review-row span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .review-row span { margin-top:3px; color:var(--workspace-muted); font-size:11px; }
  .evidence-card { border:1px solid var(--workspace-border); border-radius:11px; padding:15px; background:var(--workspace-surface); }
  .evidence-card h2 { margin:4px 0 0; font-size:20px; line-height:1.3; }
  .evidence-card p { color:var(--workspace-muted); }
  .evidence-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:13px 0; }
  .evidence-grid div { min-width:0; border-radius:9px; padding:9px; background:var(--workspace-raised); }
  .evidence-grid span,.evidence-grid strong { display:block; overflow-wrap:anywhere; }
  .evidence-grid span { color:var(--workspace-muted); font-size:10px; }
  .proposal-excerpt { max-height:42vh; overflow:auto; margin-top:12px; border:1px solid var(--workspace-border); border-radius:9px; padding:12px; background:var(--workspace-bg); color:var(--workspace-text); font:400 12px/1.55 var(--workspace-font-sans); white-space:pre-wrap; overflow-wrap:anywhere; }
  .review-conflict { margin-bottom:10px; border-left:3px solid #d97706; padding:9px 10px; background:color-mix(in srgb,#d97706 10%,var(--workspace-surface)); font-size:12px; }
  .review-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:12px; }
  .workspace-primary,.workspace-danger,.workspace-secondary { min-height:44px; border-radius:9px; padding:8px 13px; font-weight:700; }
  .workspace-primary { border:0; background:var(--workspace-accent); color:#07130e; }
  .workspace-danger { border:1px solid #b54444; background:color-mix(in srgb,#b54444 13%,var(--workspace-surface)); color:var(--workspace-text); }
  .workspace-secondary { border:1px solid var(--workspace-border); background:var(--workspace-raised); color:var(--workspace-text); }
  .workspace-primary:disabled,.workspace-danger:disabled,.workspace-secondary:disabled { opacity:.48; cursor:not-allowed; }
  .review-running { margin:0 0 10px; color:var(--workspace-muted); }
  .review-back { display:none; min-height:40px; margin-bottom:8px; border:0; background:transparent; color:var(--workspace-accent); }
  .confirmation-impact { border-left:3px solid var(--workspace-accent); padding:8px 10px; background:var(--workspace-raised); }
  .confirmation-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:14px; }
  .reason-box { box-sizing:border-box; width:100%; min-height:74px; resize:vertical; border:1px solid var(--workspace-border); border-radius:9px; padding:9px; background:var(--workspace-bg); color:var(--workspace-text); }
  .workspace-technical-details dl > div { display:grid; grid-template-columns:110px 1fr; gap:8px; padding:5px 10px; }
  .workspace-technical-details dd { margin:0; overflow-wrap:anywhere; }
  @media (min-width:681px) and (max-width:900px) { .review-regions { grid-template-columns:minmax(220px,34%) minmax(0,66%); } }
  @media (max-width:680px) { .review-regions { display:block; } .review-list-region { border-right:0; } .review-back { display:inline-flex; align-items:center; } .evidence-grid { grid-template-columns:1fr; } .proposal-excerpt { max-height:34vh; } }
`;

const UTILITY = renderWorkspaceUtilityDisclosure({
  label: 'Tiện ích',
  refreshLabel: 'Làm mới hàng chờ',
  studioLabel: 'Mở NovelOS Studio',
  studioUrl: '#',
  technicalLabel: 'Thông tin kỹ thuật',
});

const CONFIRMATION = renderWorkspaceDialog({
  id: 'review-confirmation',
  title: 'Xác nhận quyết định',
  closeLabel: 'Đóng',
  bodyHtml: `<p id="review-confirmation-copy"></p><p class="confirmation-impact">NovelOS sẽ xin đúng quyền cho quyết định này, đọc lại base và chỉ áp dụng nếu bằng chứng còn fresh.</p><label id="review-reason-group" hidden>Lý do từ chối (tùy chọn)<textarea class="reason-box" id="review-reason" maxlength="1000"></textarea></label><div class="confirmation-actions"><button class="workspace-secondary" id="review-cancel" type="button">Hủy</button><button class="workspace-primary" id="review-confirm" type="button">Xác nhận</button></div>`,
});

const BODY = `
  <main class="review-app">
    <header class="workspace-toolbar"><div class="review-brand"><span class="workspace-brand-mark" aria-hidden="true"></span><div><span class="workspace-eyebrow">NOVELOS · REVIEW</span><h1 class="workspace-title" id="review-project-name">Review</h1></div></div><div class="workspace-toolbar-actions">${UTILITY}</div></header>
    <section class="workspace-project-header"><div><strong class="workspace-project-name">Quyết định của tác giả</strong><span class="workspace-project-detail" id="review-progress">Đang tải hàng chờ…</span></div><span class="workspace-project-status" id="review-status"></span></section>
    <div class="review-regions" id="review-content" data-compact-view="list" aria-busy="true">
      <aside class="review-list-region" data-compact-region="list" tabindex="-1"><div class="pane-heading"><h2>Chờ duyệt</h2><span id="review-count"></span></div><div id="review-list"></div></aside>
      <section class="review-focus-region" id="review-focus" data-compact-region="focus" tabindex="-1"><button class="review-back" id="review-back" type="button">← Quay lại hàng chờ</button><p class="review-running" id="review-running" role="status" hidden>Đang xin quyền, kiểm tra base và áp dụng quyết định…</p><div class="review-conflict" id="review-conflict" hidden></div><div id="review-evidence"></div><div class="review-actions" id="review-actions" hidden><button class="workspace-danger" id="review-reject" type="button">Từ chối</button><button class="workspace-primary" id="review-approve" type="button">Phê duyệt</button></div><div class="review-actions"><button class="workspace-secondary" id="review-refresh-evidence" type="button">Làm mới bằng chứng</button><button class="workspace-primary" id="review-next" type="button" hidden>Xem review tiếp theo</button><button class="workspace-secondary" id="review-back-work" type="button" hidden>Quay lại công việc</button></div></section>
    </div>
    ${CONFIRMATION}
  </main>
`;

export const REVIEW_WORKSPACE_HTML = buildWorkspaceDocument({
  title: 'NovelOS Review Workspace',
  bodyHtml: BODY,
  runtime: REVIEW_WORKSPACE_RUNTIME,
  lang: 'vi',
  layout: 'fullscreen',
  styles: STYLES,
});
