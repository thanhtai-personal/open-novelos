import {
  AUTHOR_HUB_ACTIONS,
  AUTHOR_HUB_ACTION_GROUPS,
} from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';
import { buildAuthorHubRuntime } from '@server/root/modules/author-mcp/author-mcp-author-hub-runtime';
import { AUTHOR_HUB_STYLES } from '@server/root/modules/author-mcp/author-mcp-author-hub-styles';
import {
  buildWorkspaceDocument,
  escapeWorkspaceHtml,
} from '@server/root/modules/author-mcp/author-mcp-workspace-ui';

const actionsById = new Map(
  AUTHOR_HUB_ACTIONS.map((action) => [action.id, action]),
);

// The Figma reference supplies presentation only. Copy and follow-up action IDs,
// prompts, author permissions and project selection remain the existing contracts.
const GROUP_ORNAMENTS: Record<string, { dao: string; hint: string }> = {
  writing: { dao: '', hint: 'PHÁP BẢO VĂN CHƯƠNG' },
  continuity: { dao: '', hint: 'THẦN THỨC ĐỐI CHIẾU' },
  permissions: { dao: '', hint: 'THIÊN ĐẠO SẮC LỆNH' },
};
// An entry marks a permission action (checkbox row). An empty label shows no badge.
const ACTION_BADGES: Record<string, { label: string; theme: string }> = {
  'grant-approve': { label: '', theme: 'gold' },
  'grant-soft-delete': { label: '', theme: 'rose' },
  'grant-rule-waiver': { label: 'Miễn Luật', theme: 'jade' },
};

const actionGroups = AUTHOR_HUB_ACTION_GROUPS.map((group) => {
  const ornament = GROUP_ORNAMENTS[group.id];
  const buttons = group.actionIds
    .map((id) => {
      const action = actionsById.get(id);
      if (!action) throw new Error(`Unknown Author Hub action: ${id}`);
      const primary = id === 'continue-chapter' ? ' home-action--primary' : '';
      const badge = ACTION_BADGES[id];
      const badgeHtml = badge?.label
        ? ` <span class="home-action-badge home-action-badge--${badge.theme}" aria-hidden="true">${escapeWorkspaceHtml(badge.label)}</span>`
        : '';
      const grantedHtml = badge
        ? `<span class="home-granted" data-author-granted="${escapeWorkspaceHtml(action.id)}" role="status" hidden>Đã cấp quyền <button class="home-revoke" type="button" data-author-revoke="${escapeWorkspaceHtml(action.id)}" aria-label="Thu hồi: ${escapeWorkspaceHtml(action.label.replace('Cấp quyền', 'Quyền'))}">Thu hồi</button></span>`
        : '';
      if (badge) return `
        <div class="home-action-row home-permission-row">
          <label class="home-permission-label" for="home-permission-${escapeWorkspaceHtml(action.id)}">
            <input id="home-permission-${escapeWorkspaceHtml(action.id)}" type="checkbox" data-author-permission="${escapeWorkspaceHtml(action.id)}">
            <span class="home-permission-copy"><span class="home-action-heading"><span class="home-action-label">${escapeWorkspaceHtml(action.label.replace('Cấp quyền', 'Quyền'))}</span>${badgeHtml}</span><span class="home-action-description">${escapeWorkspaceHtml(action.description)}</span><span class="home-action-feedback" data-author-feedback="${escapeWorkspaceHtml(action.id)}" role="status" aria-live="polite" hidden></span></span>
          </label>
          ${grantedHtml}
        </div>`;
      return `
        <div class="home-action-row${primary ? ' home-action-row--primary' : ''}">
          <button class="home-action${primary}" type="button" data-author-action="${escapeWorkspaceHtml(action.id)}">
            <span class="home-action-heading">${id === 'continue-chapter' ? '<span class="home-active-dot" aria-hidden="true"></span>' : ''}<span class="home-action-label">${escapeWorkspaceHtml(action.label)}</span>${badgeHtml}</span>
            <span class="home-action-description">${escapeWorkspaceHtml(action.description)}</span>
            <span class="home-action-feedback" data-author-feedback="${escapeWorkspaceHtml(action.id)}" role="status" aria-live="polite" hidden></span>
          </button>
          <button class="home-copy" type="button" data-author-copy="${escapeWorkspaceHtml(action.id)}" title="Sao chép prompt" aria-label="Sao chép prompt: ${escapeWorkspaceHtml(action.label)}">
            <svg class="home-copy-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
          </button>
          ${grantedHtml}
        </div>`;
    })
    .join('');

  return `
    <section class="home-action-group" data-author-group="${escapeWorkspaceHtml(group.id)}" aria-labelledby="home-group-${escapeWorkspaceHtml(group.id)}">
      <div class="home-group-header">
        <div class="home-group-leading">
          <span class="home-group-stripe" aria-hidden="true"></span>
          <h2 class="home-group-title" id="home-group-${escapeWorkspaceHtml(group.id)}">${escapeWorkspaceHtml(group.label)}</h2>
        </div>
      </div>
      <div class="home-actions">${buttons}</div>
      ${group.id === 'permissions' ? `<div class="home-permission-actions"><button class="home-permission-submit" type="button" data-author-permission-submit disabled>Cấp quyền</button><button class="home-copy" type="button" data-author-permission-copy disabled title="Sao chép prompt cho các quyền đã chọn" aria-label="Sao chép prompt cho các quyền đã chọn"><svg class="home-copy-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button></div>` : ''}
    </section>`;
}).join('');

const AUTHOR_HUB_BODY = `
  <main id="author-home" aria-labelledby="author-home-title">
    <section class="home-shell">
      <div class="home-ambient home-ambient--top" aria-hidden="true"></div>
      <div class="home-ambient home-ambient--middle" aria-hidden="true"></div>
      <div class="home-ambient home-ambient--bottom" aria-hidden="true"></div>
      <div class="home-status-bar" aria-label="NovelOS Author Hub">
        <span class="home-qi-label"><span class="home-qi-dot" aria-hidden="true"></span> Linh Lực: <strong>Viên Mãn</strong></span>
        <span class="home-status-right"><span class="home-canon-tag">NOVELOS</span><span class="home-connected"><span aria-hidden="true" class="home-connected-mark">✦</span> Sáng tác</span></span>
      </div>
      <div class="home-scroll-content">
        <header class="home-header">
          <div class="home-logo-frame">
            <span class="workspace-brand-mark home-logo" role="img" aria-label="Biểu tượng NovelOS"></span>
            <span class="home-logo-spark" aria-hidden="true"></span>
          </div>
          <div class="home-header-copy">
            <div class="home-brand-line"><span class="home-eyebrow">NOVELOS AUTHOR</span><span class="home-realm">✦ Tu Chân Giới</span></div>
            <h1 id="author-home-title">Bạn muốn làm gì?</h1>
            <p>Chọn một tác vụ để tiếp tục trong cuộc trò chuyện.</p>
          </div>
        </header>
        <div class="home-project-field" id="home-project-field">
          <label for="home-project-select">Dự án đang làm việc</label>
          <select id="home-project-select" aria-describedby="home-project-help" disabled>
            <option value="">Đang tải dự án…</option>
          </select>
          <p id="home-project-help" role="status">Đang đọc danh sách dự án.</p>
        </div>
        <section class="home-project-field home-style-field" id="home-style-field" aria-labelledby="home-style-title">
          <h2 class="home-style-title" id="home-style-title">Giọng văn chính</h2>
          <div class="home-style-current" id="home-style-current" role="status" aria-live="polite">
            <span class="home-style-current-label">Đang dùng</span>
            <strong id="home-style-current-name">Đang đọc giọng văn…</strong>
            <span class="home-style-current-summary" id="home-style-current-summary"></span>
          </div>
          <label class="home-style-search-label" for="home-style-search">Tìm và chọn giọng văn</label>
          <input id="home-style-search" type="search" placeholder="Nhập tên hoặc mô tả giọng văn…" autocomplete="off" aria-controls="home-style-list" aria-describedby="home-style-help" disabled>
          <ul class="home-style-list" id="home-style-list" aria-label="Giọng văn của dự án"></ul>
          <p id="home-style-help" role="status" aria-live="polite">Giọng văn chính chỉ định cách biểu đạt; không thay đổi canon hay chỉ dẫn của bạn.</p>
        </section>
        <div class="home-action-groups" aria-label="Tác vụ dành cho tác giả">
          ${actionGroups}
        </div>
        <p class="home-copy-status" id="home-copy-status" role="status" aria-live="polite" hidden></p>
        <section class="home-copy-fallback" id="home-copy-fallback" aria-labelledby="home-copy-fallback-title" hidden>
          <h2 id="home-copy-fallback-title">Sao chép thủ công</h2>
          <p>Ứng dụng chat chưa cho phép ghi clipboard tự động. Nội dung đã được chọn; nhấn Ctrl+C (hoặc Cmd+C trên Mac) để sao chép rồi dán ra chỉnh sửa.</p>
          <textarea id="home-copy-fallback-text" aria-label="Nội dung prompt để sao chép thủ công" readonly rows="6"></textarea>
          <button class="home-copy-close" data-author-copy-close type="button">Đóng</button>
        </section>
      </div>
      <footer class="home-footer">
        <span class="home-footer-brand"><span aria-hidden="true">✦</span> Thiên Đạo Trợ Lý · NovelOS</span>
        <span class="home-footer-state">AUTHOR HUB</span>
      </footer>
    </section>
  </main>
`;

export function buildAuthorHubDocument() {
  return buildWorkspaceDocument({
    title: 'NovelOS Author Hub',
    bodyHtml: AUTHOR_HUB_BODY,
    runtime: buildAuthorHubRuntime(),
    lang: 'vi',
    layout: 'inline',
    styles: AUTHOR_HUB_STYLES,
  });
}
