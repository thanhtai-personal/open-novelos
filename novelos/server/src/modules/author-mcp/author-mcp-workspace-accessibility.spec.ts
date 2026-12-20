import { Script } from 'node:vm';
import { AUTHOR_HUB_HTML } from '@server/root/modules/author-mcp/author-mcp-author-hub-ui';
import { CHAPTER_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-chapter-workspace';
import { OUTLINE_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-outline-workspace';
import { REVIEW_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-review-workspace';
import { AUTHOR_WORKSPACE_COPY } from '@server/root/modules/author-mcp/author-mcp-workspace-copy';

const surfaces = [
  ['Home', AUTHOR_HUB_HTML],
  ['Outline', OUTLINE_WORKSPACE_HTML],
  ['Chapter', CHAPTER_WORKSPACE_HTML],
  ['Review', REVIEW_WORKSPACE_HTML],
] as const;

describe.each(surfaces)(
  '%s responsive accessibility contract',
  (_name, html) => {
    it('keeps the document and inline runtime valid', () => {
      expect(html).toContain('<meta name="viewport"');
      expect(html).toContain(
        'html, body { width: 100%; min-width: 0; max-width: 100%; }',
      );
      expect(html).toContain('overflow-x: hidden');
      expect(html).toContain('@media (max-width: 360px)');
      const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1];
      expect(() => new Script(script!)).not.toThrow();
    });

    it('provides visible focus, reachable targets and non-motion feedback', () => {
      expect(html).toContain(':focus-visible');
      expect(html).toContain('min-height: 44px');
      expect(html).toContain('overflow-wrap: anywhere');
      expect(html).toContain('@media (prefers-reduced-motion: reduce)');
      expect(html).toContain('role="status" aria-live="polite"');
      expect(html).toContain('.workspace-live-status[data-kind="error"]');
    });
  },
);

describe('focused workspace selection semantics', () => {
  it.each([
    ['Outline', OUTLINE_WORKSPACE_HTML],
    ['Chapter', CHAPTER_WORKSPACE_HTML],
    ['Review', REVIEW_WORKSPACE_HTML],
  ])('%s exposes list/focus and current selection semantics', (_name, html) => {
    expect(html).toContain('data-compact-region="list"');
    expect(html).toContain('data-compact-region="focus"');
    expect(html).toContain("setAttribute('aria-current'");
    expect(html).toContain("ws.setCompactView(content, 'focus')");
  });

  it('keeps Review confirmation named and modal', () => {
    expect(REVIEW_WORKSPACE_HTML).toContain('role="dialog"');
    expect(REVIEW_WORKSPACE_HTML).toContain('aria-modal="true"');
    expect(REVIEW_WORKSPACE_HTML).toContain(
      'aria-labelledby="review-confirmation-title"',
    );
  });
});

describe('workspace locale coverage', () => {
  it.each(['loading', 'systemErrorAction', 'toolUnavailable'] as const)(
    'defines %s in Vietnamese and English',
    (key) => {
      expect(AUTHOR_WORKSPACE_COPY.vi[key]).toBeTruthy();
      expect(AUTHOR_WORKSPACE_COPY.en[key]).toBeTruthy();
    },
  );

  it('keeps long Vietnamese and English host messages wrap-safe', () => {
    expect(AUTHOR_WORKSPACE_COPY.vi.toolUnavailable.length).toBeGreaterThan(30);
    expect(AUTHOR_WORKSPACE_COPY.en.toolUnavailable.length).toBeGreaterThan(30);
    expect(AUTHOR_HUB_HTML).toContain(
      'button, [role="button"], a, summary { min-width: 0; overflow-wrap: anywhere; }',
    );
  });
});
