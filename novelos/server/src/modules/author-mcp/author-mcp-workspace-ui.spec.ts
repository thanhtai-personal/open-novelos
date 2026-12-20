import { Script } from 'node:vm';
import { CHAPTER_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-chapter-workspace';
import { OUTLINE_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-outline-workspace';
import { REVIEW_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-review-workspace';
import { AUTHOR_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-workspace-runtime';
import {
  AUTHOR_WORKSPACE_RESOURCE_URIS,
  buildWorkspaceDocument,
  escapeWorkspaceHtml,
  normalizeWorkspaceLocale,
  renderWorkspaceActivityStrip,
  renderWorkspaceDialog,
  renderWorkspaceProjectHeader,
  renderWorkspaceState,
  renderWorkspaceToolbar,
  renderWorkspaceUtilityDisclosure,
  workspaceCopy,
} from '@server/root/modules/author-mcp/author-mcp-workspace-ui';

describe('Author MCP shared workspace UI', () => {
  function runtimeElement() {
    return {
      hidden: false,
      children: [] as unknown[],
      dataset: {} as Record<string, string>,
      textContent: '',
      append(this: { children: unknown[] }, ...children: unknown[]) {
        this.children.push(...children);
      },
      replaceChildren(this: { children: unknown[] }, ...children: unknown[]) {
        this.children = children;
      },
      setAttribute(this: Record<string, unknown>, name: string, value: string) {
        this[name] = value;
      },
      addEventListener() {},
    };
  }

  it('defines independent stable resource URIs', () => {
    expect(AUTHOR_WORKSPACE_RESOURCE_URIS).toEqual({
      home: 'ui://novelos/author-hub-v23.html',
      outline: 'ui://novelos/outline-workspace-v3.html',
      chapters: 'ui://novelos/chapter-workspace-v3.html',
      review: 'ui://novelos/review-workspace-v3.html',
    });
  });

  it('normalizes the supported locale convention', () => {
    expect(normalizeWorkspaceLocale('en-US')).toBe('en');
    expect(normalizeWorkspaceLocale('vi-VN')).toBe('vi');
    expect(normalizeWorkspaceLocale(undefined)).toBe('vi');
    expect(workspaceCopy('en', 'loading')).toContain('preparing');
  });

  it('builds a self-contained accessible document with the NovelOS loading logo', () => {
    const html = buildWorkspaceDocument({
      title: 'Outline <unsafe>',
      lang: 'en',
      bodyHtml: '<main id="workspace-root"></main>',
      runtime: 'window.__workspaceReady = true;',
    });

    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<title>Outline &lt;unsafe&gt;</title>');
    expect(html).toContain('data:image/png;base64,');
    expect(html).not.toContain('/icons/novelos-mark.png');
    expect(html).toContain('NovelOS is preparing your writing workspace');
    expect(html).toContain('class="workspace-layout-inline"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('prefers-reduced-motion: reduce');
    expect(html).toContain(':focus-visible');
    expect(html).toContain('async function callTool');
    expect(html).toContain('function renderState');
    expect(html).toContain('id="workspace-system-state"');
    expect(html).toContain('function showSystemState');
    expect(html).toContain('function clearSystemState');
    expect(html).toContain('function applyLocale');
    expect(html).toContain('function formatNumber');
    expect(html).toContain('function formatDate');
    expect(html).toContain('function formatDuration');
    expect(html).toContain('function statusLabel');
    expect(html).toContain('function setCompactView');
    expect(html).toContain("event.key === 'Escape'");
    expect(html).toContain('data-workspace-copy="loading"');
    for (const state of [
      'systemLoadingTitle',
      'systemEmptyTitle',
      'systemErrorTitle',
      'systemUnauthorizedTitle',
      'systemUnsupportedTitle',
    ]) {
      expect(html).toContain(`"${state}":`);
    }
    expect(html).toContain('function rememberFocus');
    expect(html).toContain('function restoreFocus');
    expect(html).toContain('notifyIntrinsicHeight');
    expect(html).toContain('ResizeObserver');
    expect(html).toContain("html.style.height = 'max-content'");
    expect(html).toContain('html.getBoundingClientRect().height');
    expect(html).not.toContain('document.body.scrollHeight');
    expect(html).not.toContain('document.documentElement.scrollHeight');
    expect(html).toContain(
      '.workspace-layout-inline { width: 100%; min-width: 0; max-width: none; }',
    );
    expect(html).toContain('--workspace-font-sans: var(--font-sans');
    expect(html).not.toContain('font-family: Inter');
    expect(html).not.toContain('max-width: 320px');
    expect(html).not.toContain('token');
    const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1];
    expect(script).toBeDefined();
    expect(() => new Script(script!)).not.toThrow();
  });

  it('escapes server-rendered text and shared primitives', () => {
    expect(escapeWorkspaceHtml('<script>"x" & y</script>')).toBe(
      '&lt;script&gt;&quot;x&quot; &amp; y&lt;/script&gt;',
    );

    const toolbar = renderWorkspaceToolbar({
      eyebrow: 'NovelOS',
      title: '<Outline>',
      actions: [{ id: 'review', label: 'Review & approve' }],
    });
    const project = renderWorkspaceProjectHeader({
      projectName: '<Project>',
      detail: 'Chapter & outline',
      status: 'Ready',
    });
    const activity = renderWorkspaceActivityStrip({
      title: '<Draft>',
      detail: 'Running & safe',
      status: 'RUNNING',
    });
    const state = renderWorkspaceState({
      kind: 'error',
      title: '<Error>',
      message: 'Try & retry',
    });

    expect(toolbar).toContain('&lt;Outline&gt;');
    expect(toolbar).toContain('Review &amp; approve');
    expect(project).toContain('&lt;Project&gt;');
    expect(activity).toContain('&lt;Draft&gt;');
    expect(state).toContain('role="alert"');
    expect(state).not.toContain('<Error>');
  });

  it('keeps fullscreen panes responsive without horizontal overflow', () => {
    const html = buildWorkspaceDocument({
      title: 'Workspace',
      bodyHtml: '<main class="workspace-grid"></main>',
      runtime: '',
      layout: 'fullscreen',
    });
    expect(html).toContain('overflow-x: hidden');
    expect(html).toContain('@media (max-width: 900px)');
    expect(html).toContain('@media (max-width: 680px)');
    expect(html).toContain('grid-template-columns: minmax(0, 1fr)');
    expect(html).toContain('.workspace-pane-right { grid-column: 1 / -1; }');
    expect(html).toContain(
      '[data-compact-view="list"] [data-compact-region="list"]',
    );
    expect(html).toContain(
      '[data-compact-view="focus"] [data-compact-region="focus"]',
    );
  });

  it('renders a collapsed utility disclosure and accessible dialog without sensitive details', () => {
    const utility = renderWorkspaceUtilityDisclosure({
      label: 'Utilities',
      refreshLabel: 'Refresh',
      studioLabel: 'Open Studio',
      studioUrl: 'https://studio.example.test/project/one',
      technicalLabel: 'Technical details',
      technicalDetails: [
        { label: 'Project ID', value: 'project-1' },
        { label: 'Access token', value: 'secret-value' },
        { label: 'Raw error', value: 'stack trace' },
      ],
    });
    const dialog = renderWorkspaceDialog({
      id: 'confirm-review',
      title: 'Confirm review',
      closeLabel: 'Close',
      bodyHtml: '<p>Safe controlled content</p>',
    });

    expect(utility).toContain('<details class="workspace-utility">');
    expect(utility).toContain('data-workspace-utility="refresh"');
    expect(utility).toContain('data-workspace-utility="studio"');
    expect(utility).toContain('<details class="workspace-technical-details">');
    expect(utility).toContain('project-1');
    expect(utility).not.toContain('secret-value');
    expect(utility).not.toContain('stack trace');
    expect(dialog).toContain('role="dialog"');
    expect(dialog).toContain('aria-modal="true"');
    expect(dialog).toContain('aria-labelledby="confirm-review-title"');
    expect(dialog).toContain('tabindex="-1"');
    expect(dialog).toContain(' hidden');
  });

  it.each([
    ['outline', OUTLINE_WORKSPACE_HTML],
    ['chapter', CHAPTER_WORKSPACE_HTML],
    ['review', REVIEW_WORKSPACE_HTML],
  ])('keeps the %s pane shell mounted across retry states', (_name, html) => {
    expect(html).toContain('ws.showSystemState(systemState, content');
    expect(html).toContain('ws.clearSystemState(systemState, content)');
    expect(html).not.toContain('ws.renderState(content');
    expect(html).not.toContain('renderState(content');
  });

  it('shows and clears system state without replacing shell children', () => {
    const boot = runtimeElement();
    const live = runtimeElement();
    const documentElement = {
      lang: 'en',
      style: { height: '' },
      getBoundingClientRect: () => ({ height: 0 }),
    };
    const context = {
      window: {
        openai: null,
        requestAnimationFrame: () => 0,
        cancelAnimationFrame() {},
        addEventListener() {},
        setTimeout() {},
      },
      document: {
        documentElement,
        body: runtimeElement(),
        activeElement: null,
        contains: () => true,
        getElementById: (id: string) =>
          id === 'workspace-boot'
            ? boot
            : id === 'workspace-live-status'
              ? live
              : null,
        createElement: () => runtimeElement(),
      },
    };
    new Script(AUTHOR_WORKSPACE_RUNTIME).runInNewContext(context);
    const api = (context.window as Record<string, unknown>)[
      'novelosWorkspace'
    ] as {
      showSystemState: (
        stateHost: ReturnType<typeof runtimeElement>,
        shell: ReturnType<typeof runtimeElement>,
        options: Record<string, unknown>,
      ) => unknown;
      clearSystemState: (
        stateHost: ReturnType<typeof runtimeElement>,
        shell: ReturnType<typeof runtimeElement>,
      ) => void;
    };
    const pane = runtimeElement();
    const shell = runtimeElement();
    const stateHost = runtimeElement();
    shell.children = [pane];

    api.showSystemState(stateHost, shell, { kind: 'error' });
    expect(shell.hidden).toBe(true);
    expect(shell.children).toEqual([pane]);
    expect(stateHost.hidden).toBe(false);

    api.clearSystemState(stateHost, shell);
    expect(shell.hidden).toBe(false);
    expect(shell.children).toEqual([pane]);
    expect(stateHost.hidden).toBe(true);
  });

  it('reapplies copy and locale-aware formatting when the host locale changes', () => {
    const boot = runtimeElement();
    const live = runtimeElement();
    const localizedNode = runtimeElement();
    localizedNode.dataset.workspaceCopy = 'loading';
    const listeners = new Map<string, (event: unknown) => void>();
    const documentElement = {
      lang: 'en',
      style: { height: '' },
      getBoundingClientRect: () => ({ height: 0 }),
    };
    const context = {
      window: {
        openai: { locale: 'vi-VN' },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame() {},
        addEventListener(name: string, listener: (event: unknown) => void) {
          listeners.set(name, listener);
        },
        setTimeout() {},
      },
      document: {
        documentElement,
        body: runtimeElement(),
        activeElement: null,
        contains: () => true,
        querySelectorAll: () => [localizedNode],
        getElementById: (id: string) =>
          id === 'workspace-boot'
            ? boot
            : id === 'workspace-live-status'
              ? live
              : null,
        createElement: () => runtimeElement(),
      },
    };

    new Script(AUTHOR_WORKSPACE_RUNTIME).runInNewContext(context);
    const api = (context.window as Record<string, unknown>)[
      'novelosWorkspace'
    ] as {
      locale: 'vi' | 'en';
      formatNumber: (value: number) => string;
      statusLabel: (value: string) => string;
    };
    const englishNumber = api.formatNumber(1234.5);

    expect(api.locale).toBe('en');
    expect(documentElement.lang).toBe('en');
    expect(localizedNode.textContent).toContain('preparing');
    expect(api.statusLabel('RUNNING')).toBe('Running');

    listeners.get('openai:set_globals')?.({
      detail: { globals: { locale: 'vi-VN' } },
    });

    expect(api.locale).toBe('vi');
    expect(documentElement.lang).toBe('vi');
    expect(localizedNode.textContent).toContain('chuẩn bị');
    expect(api.statusLabel('RUNNING')).toBe('Đang chạy');
    expect(api.formatNumber(1234.5)).not.toBe(englishNumber);
  });
});
