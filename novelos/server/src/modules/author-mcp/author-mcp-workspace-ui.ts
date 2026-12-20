import { escapeWorkspaceHtml } from '@server/root/modules/author-mcp/author-mcp-workspace-document';

export { AUTHOR_WORKSPACE_RESOURCE_URIS } from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';

export {
  buildWorkspaceDocument,
  escapeWorkspaceHtml,
  normalizeWorkspaceLocale,
  workspaceCopy,
  type WorkspaceCopyKey,
  type WorkspaceDocumentOptions,
  type WorkspaceLocale,
} from '@server/root/modules/author-mcp/author-mcp-workspace-document';

export type WorkspaceToolbarAction = {
  id: string;
  label: string;
  ariaLabel?: string;
};

export type WorkspaceTechnicalDetail = {
  label: string;
  value: string;
};

const SENSITIVE_DETAIL_LABEL =
  /token|secret|password|authorization|cookie|prompt|stack|raw\s*error|manuscript|unpublished/i;

function safeWorkspaceUrl(value: string): string {
  const url = value.trim();
  return /^(https?:\/\/|\/(?!\/))/i.test(url) ? url : '#';
}

export function renderWorkspaceToolbar(params: {
  eyebrow: string;
  title: string;
  actions?: readonly WorkspaceToolbarAction[];
}): string {
  const actions = (params.actions ?? [])
    .map(
      (action) =>
        `<button class="workspace-toolbar-action" type="button" data-workspace-action="${escapeWorkspaceHtml(action.id)}" aria-label="${escapeWorkspaceHtml(action.ariaLabel ?? action.label)}">${escapeWorkspaceHtml(action.label)}</button>`,
    )
    .join('');
  return `<header class="workspace-toolbar"><div class="workspace-toolbar-copy"><span class="workspace-eyebrow">${escapeWorkspaceHtml(params.eyebrow)}</span><h1 class="workspace-title">${escapeWorkspaceHtml(params.title)}</h1></div><div class="workspace-toolbar-actions">${actions}</div></header>`;
}

export function renderWorkspaceUtilityDisclosure(params: {
  label: string;
  refreshLabel: string;
  studioLabel: string;
  studioUrl: string;
  technicalLabel: string;
  technicalDetails?: readonly WorkspaceTechnicalDetail[];
}): string {
  const details = (params.technicalDetails ?? [])
    .filter((detail) => !SENSITIVE_DETAIL_LABEL.test(detail.label))
    .map(
      (detail) =>
        `<div><dt>${escapeWorkspaceHtml(detail.label)}</dt><dd>${escapeWorkspaceHtml(detail.value)}</dd></div>`,
    )
    .join('');
  return `<details class="workspace-utility"><summary>${escapeWorkspaceHtml(params.label)}</summary><div class="workspace-utility-menu"><button type="button" data-workspace-utility="refresh">${escapeWorkspaceHtml(params.refreshLabel)}</button><a data-workspace-utility="studio" href="${escapeWorkspaceHtml(safeWorkspaceUrl(params.studioUrl))}" target="_blank" rel="noopener noreferrer">${escapeWorkspaceHtml(params.studioLabel)}</a><details class="workspace-technical-details"><summary>${escapeWorkspaceHtml(params.technicalLabel)}</summary><dl>${details}</dl></details></div></details>`;
}

export function renderWorkspaceDialog(params: {
  id: string;
  title: string;
  closeLabel: string;
  bodyHtml: string;
}): string {
  const id = params.id.replace(/[^a-zA-Z0-9_-]/g, '-');
  return `<section class="workspace-dialog-backdrop" id="${escapeWorkspaceHtml(id)}" role="dialog" aria-modal="true" aria-labelledby="${escapeWorkspaceHtml(id)}-title" aria-hidden="true" tabindex="-1" hidden><div class="workspace-dialog"><header><h2 id="${escapeWorkspaceHtml(id)}-title">${escapeWorkspaceHtml(params.title)}</h2><button type="button" data-workspace-dialog-close aria-label="${escapeWorkspaceHtml(params.closeLabel)}">${escapeWorkspaceHtml(params.closeLabel)}</button></header><div class="workspace-dialog-body">${params.bodyHtml}</div></div></section>`;
}

export function renderWorkspaceProjectHeader(params: {
  projectName: string;
  detail?: string;
  status?: string;
}): string {
  return `<section class="workspace-project-header" aria-label="${escapeWorkspaceHtml(params.projectName)}"><div><strong class="workspace-project-name">${escapeWorkspaceHtml(params.projectName)}</strong><span class="workspace-project-detail">${escapeWorkspaceHtml(params.detail ?? '')}</span></div><span class="workspace-project-status">${escapeWorkspaceHtml(params.status ?? '')}</span></section>`;
}

export function renderWorkspaceActivityStrip(params: {
  title: string;
  detail?: string;
  status?: string;
}): string {
  return `<section class="workspace-activity-strip" aria-live="polite"><span class="workspace-activity-status">${escapeWorkspaceHtml(params.status ?? '')}</span><div><strong>${escapeWorkspaceHtml(params.title)}</strong><span>${escapeWorkspaceHtml(params.detail ?? '')}</span></div></section>`;
}

export function renderWorkspaceState(params: {
  kind: 'loading' | 'empty' | 'error';
  title: string;
  message?: string;
}): string {
  return `<section class="workspace-state workspace-state-${params.kind}" data-workspace-state="${params.kind}" role="${params.kind === 'error' ? 'alert' : 'status'}"><strong>${escapeWorkspaceHtml(params.title)}</strong><p>${escapeWorkspaceHtml(params.message ?? '')}</p></section>`;
}
