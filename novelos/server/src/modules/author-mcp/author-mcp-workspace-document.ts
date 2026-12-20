import { AUTHOR_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-workspace-runtime';
import { AUTHOR_WORKSPACE_STYLES } from '@server/root/modules/author-mcp/author-mcp-workspace-styles';
import {
  normalizeWorkspaceLocale,
  workspaceCopy,
  type WorkspaceLocale,
} from '@server/root/modules/author-mcp/author-mcp-workspace-copy';

export {
  normalizeWorkspaceLocale,
  workspaceCopy,
  type WorkspaceCopyKey,
  type WorkspaceLocale,
} from '@server/root/modules/author-mcp/author-mcp-workspace-copy';

export type WorkspaceDocumentOptions = {
  title: string;
  bodyHtml: string;
  runtime: string;
  lang?: WorkspaceLocale;
  layout?: 'inline' | 'fullscreen';
  styles?: string;
  loadingLabel?: string;
};

export function escapeWorkspaceHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildWorkspaceDocument({
  title,
  bodyHtml,
  runtime,
  lang = 'vi',
  layout = 'inline',
  styles = '',
  loadingLabel,
}: WorkspaceDocumentOptions): string {
  const resolvedLocale = normalizeWorkspaceLocale(lang);
  const bootLabel = loadingLabel ?? workspaceCopy(resolvedLocale, 'loading');
  return `<!doctype html>
<html lang="${resolvedLocale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeWorkspaceHtml(title)}</title>
  <style>${AUTHOR_WORKSPACE_STYLES}${styles}</style>
</head>
<body class="workspace-layout-${layout}">
  <div class="workspace-boot" id="workspace-boot" role="status" aria-live="polite" aria-busy="true">
    <div class="workspace-boot-content"><span class="workspace-brand-mark workspace-boot-logo" aria-hidden="true"></span><span class="workspace-boot-label" data-workspace-copy="loading">${escapeWorkspaceHtml(bootLabel)}</span></div>
  </div>
  <div class="workspace-live-status" id="workspace-live-status" role="status" aria-live="polite" hidden></div>
  <div class="workspace-system-state" id="workspace-system-state" hidden></div>
  ${bodyHtml}
  <script>${AUTHOR_WORKSPACE_RUNTIME}${runtime}</script>
</body>
</html>`;
}
