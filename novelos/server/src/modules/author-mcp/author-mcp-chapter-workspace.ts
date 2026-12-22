import {
  deriveChapterPresentation,
  type ChapterPresentation,
  type ChapterPresentationMode,
} from '@server/root/modules/author-mcp/author-mcp-chapter-presentation';
import { CHAPTER_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-chapter-workspace-runtime';
import { AUTHOR_WORKSPACE_RESOURCE_URIS } from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';
import {
  buildWorkspaceDocument,
  renderWorkspaceUtilityDisclosure,
} from '@server/root/modules/author-mcp/author-mcp-workspace-ui';

export {
  deriveChapterPresentation,
  type ChapterPresentation,
  type ChapterPresentationMode,
};

export const CHAPTER_WORKSPACE_RESOURCE_URI =
  AUTHOR_WORKSPACE_RESOURCE_URIS.chapters;

const CHAPTER_CONTENT_PAGE_SIZE = 12_000;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function branchLabel(value: unknown): string {
  const branch = typeof value === 'string' ? value.toUpperCase() : '';
  if (branch === 'WORKING' || branch === 'CURRENT') return 'Đang viết';
  if (branch === 'PUBLIC' || branch === 'PUBLISHED') return 'Công khai';
  return branch === 'APPROVED' ? 'Đã duyệt' : 'Chưa rõ';
}

function isChapterReview(value: Record<string, unknown>): boolean {
  const reviewType =
    typeof value.reviewType === 'string' ? value.reviewType : '';
  return reviewType.toUpperCase().includes('CHAPTER');
}

export function buildChapterWorkspaceData(params: {
  chapters: unknown;
  progress: unknown;
  selectedChapter?: unknown;
  pendingReviews?: unknown;
  activities: unknown[];
  selectedChapterId?: string;
}) {
  const chapters = record(params.chapters);
  const rows = array(chapters.items).map(record);
  const items: Array<Record<string, unknown> & { branchLabel: string }> =
    rows.map((item) => ({
      ...item,
      branchLabel: branchLabel(item.versionKind ?? item.branch ?? item.status),
    }));
  const exact = record(params.selectedChapter);
  const exactListItem =
    typeof exact.id === 'string'
      ? items.find((item) => item.id === exact.id)
      : undefined;
  const selected = Object.keys(exact).length
    ? { ...exactListItem, ...exact }
    : params.selectedChapterId
      ? (items.find((item) => item.id === params.selectedChapterId) ?? null)
      : null;
  const selectedId =
    selected && typeof selected.id === 'string' ? selected.id : null;
  const pendingReview = selectedId
    ? (array(record(params.pendingReviews).reviews)
        .map(record)
        .find(
          (item) => item.targetId === selectedId && isChapterReview(item),
        ) ?? null)
    : null;
  const data = {
    items,
    page: {
      page: Number.isFinite(chapters.page) ? chapters.page : 1,
      pageSize: Number.isFinite(chapters.pageSize) ? chapters.pageSize : 20,
      total: Number.isFinite(chapters.total) ? chapters.total : items.length,
    },
    progress: record(params.progress),
    selectedChapter: selected,
    pendingReview,
    selectionMissing: Boolean(params.selectedChapterId && !selected),
    activities: params.activities,
  };
  return {
    ...data,
    presentation: deriveChapterPresentation({
      ...data,
      selectionRequested: Boolean(params.selectedChapterId),
    }),
  };
}

export function buildChapterProposalContentPage(params: {
  evidence: unknown;
  chapterId: string;
  reviewId: string;
  contentOffset: number;
  maxChars?: number;
}) {
  const evidence = record(params.evidence);
  if (
    evidence.reviewId !== params.reviewId ||
    evidence.targetId !== params.chapterId
  ) {
    throw new Error('CHAPTER_REVIEW_MISMATCH');
  }
  const content =
    typeof evidence.proposedContentMd === 'string'
      ? evidence.proposedContentMd
      : '';
  if (
    !Number.isSafeInteger(params.contentOffset) ||
    params.contentOffset < 0 ||
    params.contentOffset > content.length
  ) {
    throw new Error('CHAPTER_CONTENT_OFFSET_INVALID');
  }
  const maxChars = Math.max(
    1,
    Math.min(params.maxChars ?? CHAPTER_CONTENT_PAGE_SIZE, 64_000),
  );
  const nextOffset = params.contentOffset + maxChars;
  return {
    source: 'PROPOSED' as const,
    reviewId: params.reviewId,
    targetVersionId:
      typeof evidence.targetVersionId === 'string'
        ? evidence.targetVersionId
        : null,
    baseVersionId:
      typeof evidence.expectedBaseVersionId === 'string'
        ? evidence.expectedBaseVersionId
        : null,
    contentMd: content.slice(params.contentOffset, nextOffset),
    contentOffset: params.contentOffset,
    contentTotalChars: content.length,
    nextContentOffset: nextOffset < content.length ? nextOffset : null,
  };
}

export function buildChapterRevisionLaunch(value: unknown) {
  const chapter = record(value);
  if (
    typeof chapter.id !== 'string' ||
    typeof chapter.baseVersionId !== 'string' ||
    typeof chapter.baseOwnerRevision !== 'number'
  ) {
    throw new Error('CHAPTER_BASE_REQUIRED');
  }
  return {
    chapterId: chapter.id,
    branch: typeof chapter.branch === 'string' ? chapter.branch : 'CURRENT',
    baseVersionId: chapter.baseVersionId,
    baseOwnerRevision: chapter.baseOwnerRevision,
  };
}

const STYLES = `
  body { background:var(--workspace-bg); }
  .workspace-layout-fullscreen { min-height:0; }
  .chapter-app { min-height:0; background:var(--workspace-bg); }
  .chapter-brand { display:flex; gap:10px; align-items:center; }
  .chapter-brand .workspace-brand-mark { width:28px; height:28px; }
  .chapter-regions { display:grid; grid-template-columns:minmax(240px,300px) minmax(0,1fr); min-height:0; }
  .chapter-list-region,.chapter-focus-region { min-width:0; padding:16px; }
  .chapter-list-region { border-right:1px solid var(--workspace-border); }
  .pane-heading,.chapter-detail-heading { display:flex; justify-content:space-between; gap:10px; align-items:flex-start; margin-bottom:10px; }
  .pane-heading h2 { margin:0; font-size:14px; }
  .chapter-list-root { max-height:calc(100vh - 210px); overflow:auto; scrollbar-gutter:stable; }
  .chapter-list { display:grid; gap:7px; margin:0; padding:0; list-style:none; }
  .chapter-row { width:100%; border:1px solid var(--workspace-border); border-radius:9px; padding:10px; background:var(--workspace-surface); color:var(--workspace-text); text-align:left; }
  .chapter-row[aria-current='true'] { border-color:var(--workspace-accent); background:color-mix(in srgb,var(--workspace-accent) 9%,var(--workspace-surface)); }
  .chapter-row strong,.chapter-row span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .chapter-row span,.chapter-detail-meta { margin-top:2px; color:var(--workspace-muted); font-size:11px; }
  .chapter-detail { border:1px solid var(--workspace-border); border-radius:11px; padding:15px; background:var(--workspace-surface); }
  .chapter-detail h2 { margin:4px 0 0; font:700 22px/1.3 ui-serif,Georgia,serif; }
  .chapter-action { margin:12px 0; border-top:1px solid var(--workspace-border); padding-top:12px; }
  .chapter-action p { margin:0; color:var(--workspace-muted); font-size:12px; line-height:1.5; }
  .chapter-pending { margin:10px 0; border-left:3px solid #d97706; padding:9px 10px; background:color-mix(in srgb,#d97706 10%,var(--workspace-surface)); }
  .chapter-prose-meta { margin:9px 0; color:var(--workspace-muted); font-size:11px; }
  .chapter-prose { box-sizing:border-box; width:100%; min-height:320px; max-height:calc(100vh - 300px); overflow:auto; scrollbar-gutter:stable; margin:0; border:1px solid var(--workspace-border); border-radius:9px; padding:16px; background:var(--workspace-bg); color:var(--workspace-text); font:400 14px/1.72 ui-serif,Georgia,serif; white-space:pre-wrap; overflow-wrap:anywhere; }
  .workspace-primary { min-height:44px; margin-top:9px; border:0; border-radius:9px; padding:8px 12px; background:var(--workspace-accent); color:#07130e; font-weight:700; }
  .workspace-primary:disabled { opacity:.48; cursor:not-allowed; }
  .pager { display:flex; gap:7px; margin-top:10px; }
  .pager button { flex:1; min-height:40px; border:1px solid var(--workspace-border); border-radius:8px; background:var(--workspace-surface); color:var(--workspace-text); }
  .chapter-back { display:none; min-height:40px; margin-bottom:8px; border:0; background:transparent; color:var(--workspace-accent); }
  .workspace-activity-strip { margin-bottom:12px; }
  .workspace-technical-details dl > div { display:grid; grid-template-columns:100px 1fr; gap:8px; padding:5px 10px; }
  .workspace-technical-details dd { margin:0; overflow-wrap:anywhere; }
  @media (min-width:681px) and (max-width:900px) { .chapter-regions { grid-template-columns:minmax(220px,34%) minmax(0,66%); } }
  @media (max-width:680px) { .chapter-regions { display:block; } .chapter-list-region { border-right:0; } .chapter-back { display:inline-flex; align-items:center; } .chapter-prose { min-height:280px; max-height:58vh; } }
`;

const UTILITY = renderWorkspaceUtilityDisclosure({
  label: 'Tiện ích',
  refreshLabel: 'Làm mới',
  studioLabel: 'Mở NovelOS Studio',
  studioUrl: '#',
  technicalLabel: 'Thông tin kỹ thuật',
});

const BODY = `
  <main class="chapter-app">
    <header class="workspace-toolbar"><div class="chapter-brand"><span class="workspace-brand-mark" aria-hidden="true"></span><div><span class="workspace-eyebrow">NOVELOS · CHƯƠNG</span><h1 class="workspace-title" id="chapter-project-name">Chương</h1></div></div><div class="workspace-toolbar-actions">${UTILITY}</div></header>
    <section class="workspace-project-header"><div><strong class="workspace-project-name">Bản thảo và tiến độ</strong><span class="workspace-project-detail" id="chapter-progress"></span></div><span class="workspace-project-status" id="chapter-next"></span></section>
    <div class="chapter-regions" id="chapter-content" data-compact-view="list" aria-busy="true">
      <aside class="chapter-list-region" data-compact-region="list" tabindex="-1"><div class="pane-heading"><h2>Danh sách chương</h2><span id="chapter-page"></span></div><div class="chapter-list-root" id="chapter-list"></div><div class="pager"><button id="chapter-prev" type="button">Trước</button><button id="chapter-next-page" type="button">Sau</button></div></aside>
      <section class="chapter-focus-region" data-compact-region="focus" tabindex="-1" aria-label="Nội dung chương"><button class="chapter-back" id="chapter-back" type="button">← Quay lại danh sách</button><section class="workspace-activity-strip" id="chapter-activity" hidden aria-live="polite"><span class="workspace-activity-status" id="chapter-activity-status"></span><div><strong id="chapter-activity-title"></strong><span>Phiên viết được lưu theo dự án và tác giả.</span></div></section><div id="chapter-focus-state"></div><article class="chapter-detail" id="chapter-detail"><div class="chapter-detail-heading"><div><span class="workspace-eyebrow" id="chapter-detail-eyebrow"></span><h2 id="chapter-detail-title">Chương</h2><p class="chapter-detail-meta" id="chapter-detail-meta"></p></div></div><section class="chapter-action"><p id="chapter-action-copy">NovelOS gửi đúng chương, nhánh và phiên bản nền hiện tại; nội dung không được sửa trực tiếp trong bảng điều khiển này.</p><button class="workspace-primary" id="chapter-primary" type="button">AI viết lại / sửa chương</button></section><aside class="chapter-pending" id="chapter-pending" hidden><strong>Có bản mới chờ duyệt</strong><p>Mở Review để đọc evidence và quyết định tại một nơi an toàn.</p></aside><div id="chapter-reader"><p class="chapter-prose-meta" id="chapter-prose-meta" aria-live="polite"></p><pre class="chapter-prose" id="chapter-prose" tabindex="0" aria-label="Nội dung chương đang chọn" aria-busy="false"></pre></div></article></section>
    </div>
  </main>
`;

export const CHAPTER_WORKSPACE_HTML = buildWorkspaceDocument({
  title: 'Không gian chương NovelOS',
  bodyHtml: BODY,
  runtime: CHAPTER_WORKSPACE_RUNTIME,
  lang: 'vi',
  layout: 'fullscreen',
  styles: STYLES,
});
