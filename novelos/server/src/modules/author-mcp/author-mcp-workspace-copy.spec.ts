import {
  AUTHOR_WORKSPACE_COPY,
  normalizeWorkspaceLocale,
  workspaceCopy,
} from '@server/root/modules/author-mcp/author-mcp-workspace-copy';

describe('Author MCP workspace copy', () => {
  it('keeps Vietnamese and English key sets identical', () => {
    expect(Object.keys(AUTHOR_WORKSPACE_COPY.en).sort()).toEqual(
      Object.keys(AUTHOR_WORKSPACE_COPY.vi).sort(),
    );
  });

  it('normalizes host locales and falls back unsupported values to Vietnamese', () => {
    expect(normalizeWorkspaceLocale('en-US')).toBe('en');
    expect(normalizeWorkspaceLocale('vi-VN')).toBe('vi');
    expect(normalizeWorkspaceLocale('fr-FR')).toBe('vi');
    expect(normalizeWorkspaceLocale(undefined)).toBe('vi');
    expect(workspaceCopy('fr-FR', 'loading')).toBe(
      AUTHOR_WORKSPACE_COPY.vi.loading,
    );
  });

  it('provides author-facing state and status labels in both locales', () => {
    for (const locale of ['vi', 'en'] as const) {
      expect(workspaceCopy(locale, 'systemUnauthorizedTitle')).toBeTruthy();
      expect(workspaceCopy(locale, 'systemUnsupportedMessage')).toBeTruthy();
      expect(workspaceCopy(locale, 'statusRunning')).toBeTruthy();
      expect(workspaceCopy(locale, 'statusUnknown')).toBeTruthy();
    }
  });
});
