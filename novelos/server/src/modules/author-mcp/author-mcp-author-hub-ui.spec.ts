import { Script } from 'node:vm';
import {
  AUTHOR_HUB_HTML,
  AUTHOR_HUB_RESOURCE_URI,
  buildAuthorHubProjectData,
} from '@server/root/modules/author-mcp/author-mcp-author-hub-ui';

describe('author MCP Author Hub UI', () => {
  it('publishes the nine author actions', () => {
    expect(AUTHOR_HUB_RESOURCE_URI).toBe('ui://novelos/author-hub-v23.html');
    expect(AUTHOR_HUB_HTML).toContain('class="workspace-layout-inline"');
    expect(AUTHOR_HUB_HTML).toContain('data:image/png;base64,');
    expect(AUTHOR_HUB_HTML).toContain('class="workspace-brand-mark home-logo"');
    expect(AUTHOR_HUB_HTML).toContain('class="home-logo-frame"');
    expect(AUTHOR_HUB_HTML).toContain('class="home-status-bar"');
    expect(AUTHOR_HUB_HTML).toContain('class="home-footer"');
    // The MCP iframe is isolated from Studio webfont loading: Vietnamese glyphs
    // must use Unicode-capable system fonts, not unloaded decorative fallbacks.
    expect(AUTHOR_HUB_HTML).toContain(
      '--home-font-vietnamese: system-ui, -apple-system',
    );
    expect(AUTHOR_HUB_HTML).toContain(
      'body { color: var(--home-text); font-family: var(--home-font-vietnamese)',
    );
    expect(AUTHOR_HUB_HTML).toContain(
      '#author-home button, #author-home select, #author-home textarea, #author-home input { font-family: var(--home-font-vietnamese); }',
    );
    expect(AUTHOR_HUB_HTML).toMatch(
      /\.home-header h1 \{[^}]*font-family: var\(--home-font-vietnamese\)/,
    );
    expect(AUTHOR_HUB_HTML).not.toContain('font-family: "Noto Serif"');
    expect(AUTHOR_HUB_HTML).not.toContain('font-family: "Be Vietnam Pro"');
    expect(AUTHOR_HUB_HTML).toContain('Bạn muốn làm gì?');
    expect(AUTHOR_HUB_HTML).toContain('Kiểm tra &amp; hoàn thiện');
    expect(AUTHOR_HUB_HTML).toContain('rgba(6,78,59,.76)');
    expect(AUTHOR_HUB_HTML).not.toContain('Open Ancient Tome');
    expect(AUTHOR_HUB_HTML).not.toContain('Celestial Scroll Icon');
    expect(AUTHOR_HUB_HTML).not.toContain('/icons/novelos-mark.png');
    expect(AUTHOR_HUB_HTML).toContain('id="author-home"');
    expect(AUTHOR_HUB_HTML).toContain('aria-labelledby="author-home-title"');
    for (const [id, label] of [
      ['idea-to-story', 'Viết truyện từ ý tưởng'],
      ['continue-chapter', 'Viết chương tiếp'],
      ['rewrite-vietnamese', 'Chỉnh lại chương với kỹ năng tiếng Việt'],
      ['audit-outline', 'Kiểm tra lại dàn ý qua list bugs'],
      ['audit-story-graph', 'Kiểm tra &amp; hoàn thiện Story Graph'],
      ['build-world-timeline', 'Xây World Timeline đến chương đã viết'],
    ]) {
      expect(AUTHOR_HUB_HTML).toContain(`data-author-action="${id}"`);
      expect(AUTHOR_HUB_HTML).toContain(label);
    }
    expect(AUTHOR_HUB_HTML.match(/data-author-action=/g)).toHaveLength(6);
    expect(AUTHOR_HUB_HTML.match(/data-author-copy=/g)).toHaveLength(6);
    expect(AUTHOR_HUB_HTML).toContain('data-author-permission="grant-approve"');
    expect(AUTHOR_HUB_HTML).toContain(
      'data-author-permission="grant-soft-delete"',
    );
    expect(AUTHOR_HUB_HTML).toContain(
      'data-author-permission="grant-rule-waiver"',
    );
    expect(AUTHOR_HUB_HTML).toContain('Cấp quyền Bỏ qua luật');
    expect(AUTHOR_HUB_HTML).toContain(
      'data-author-permission-submit disabled>Cấp quyền</button>',
    );
    expect(AUTHOR_HUB_HTML).toContain('data-author-permission-copy disabled');
    expect(AUTHOR_HUB_HTML).toContain('Sao chép prompt cho các quyền đã chọn');
    expect(AUTHOR_HUB_HTML).toContain('for="home-permission-grant-approve"');
    expect(AUTHOR_HUB_HTML).toContain(
      'for="home-permission-grant-soft-delete"',
    );
    expect(AUTHOR_HUB_HTML).toContain(
      'for="home-permission-grant-rule-waiver"',
    );
    expect(AUTHOR_HUB_HTML).toContain('data-author-granted="grant-approve"');
    expect(AUTHOR_HUB_HTML).toContain(
      'data-author-granted="grant-soft-delete"',
    );
    expect(AUTHOR_HUB_HTML).toContain(
      'data-author-granted="grant-rule-waiver"',
    );
    expect(AUTHOR_HUB_HTML.match(/Đã cấp quyền/g)).toHaveLength(3);
    expect(AUTHOR_HUB_HTML.match(/data-author-feedback=/g)).toHaveLength(9);
    expect(AUTHOR_HUB_HTML).toContain('Đang gửi lệnh vào cuộc trò chuyện');
    expect(AUTHOR_HUB_HTML).toContain('home-action-spin');
    expect(AUTHOR_HUB_HTML).toContain('id="home-copy-status"');
    expect(AUTHOR_HUB_HTML).toContain('.home-copy-status { position: fixed;');
    expect(AUTHOR_HUB_HTML).toContain('id="home-copy-fallback-text"');
    expect(AUTHOR_HUB_HTML).toContain('Sao chép prompt');
    expect(AUTHOR_HUB_HTML).toContain('navigator.clipboard.writeText(prompt)');
    expect(AUTHOR_HUB_HTML).toContain("document.execCommand('copy')");
    expect(AUTHOR_HUB_HTML).toContain('Ctrl+C');
    expect(AUTHOR_HUB_HTML).toContain('.home-action-row');
    expect(AUTHOR_HUB_HTML).toContain('.home-copy:focus-visible');
    expect(AUTHOR_HUB_HTML).toContain('novelos-vietnamese-native-prose');
    expect(AUTHOR_HUB_HTML).toContain('grant_review_approval_permission');
    expect(AUTHOR_HUB_HTML).toContain('grant_author_action_permission');
    expect(AUTHOR_HUB_HTML).toContain('review.approve');
    expect(AUTHOR_HUB_HTML).toContain('story.soft_delete');
    expect(AUTHOR_HUB_HTML).toContain('workflow.rule_waiver');
    expect(AUTHOR_HUB_HTML).toContain('Scrum');
    expect(AUTHOR_HUB_HTML).toContain('proposal → validation → review');
    expect(AUTHOR_HUB_HTML).toContain('sendFollowUpMessage');
    expect(AUTHOR_HUB_HTML).toContain('id="home-project-select"');
    expect(AUTHOR_HUB_HTML).toContain('for="home-project-select"');
    expect(AUTHOR_HUB_HTML).toContain('Dự án đang làm việc');
    expect(AUTHOR_HUB_HTML.indexOf('id="home-project-select"')).toBeLessThan(
      AUTHOR_HUB_HTML.indexOf('class="home-action-groups"'),
    );
    expect(AUTHOR_HUB_HTML).toContain('projectSelect.addEventListener');
    expect(AUTHOR_HUB_HTML).toContain('promptForProject');
    expect(AUTHOR_HUB_HTML).not.toContain('id="project-select"');
    expect(AUTHOR_HUB_HTML).not.toContain('id="home-primary-object"');
    expect(AUTHOR_HUB_HTML).not.toContain('id="home-primary-action"');
    expect(AUTHOR_HUB_HTML).not.toContain('id="home-launchers"');
    expect(AUTHOR_HUB_HTML).not.toContain('id="home-recent"');
    expect(AUTHOR_HUB_HTML).not.toContain('class="workspace-utility"');
    expect(AUTHOR_HUB_HTML).not.toContain('id="home-empty-project"');
    expect(AUTHOR_HUB_HTML).not.toContain('get_author_home_data');
    expect(AUTHOR_HUB_HTML).not.toContain('show_outline_workspace');
    expect(AUTHOR_HUB_HTML).not.toContain('show_chapter_workspace');
    expect(AUTHOR_HUB_HTML).not.toContain('show_review_workspace');
    expect(AUTHOR_HUB_HTML).not.toContain('openExternal');
    expect(AUTHOR_HUB_HTML).toContain('prefers-reduced-motion: reduce');
    expect(AUTHOR_HUB_HTML).toContain('<html lang="vi">');
    expect(AUTHOR_HUB_HTML).toContain('<meta charset="utf-8" />');
    expect(AUTHOR_HUB_HTML).toContain(
      '#author-home { width: 100%; min-width: 0; max-width: none; margin: 0; }',
    );
    expect(AUTHOR_HUB_HTML).not.toContain('.home-shell { max-width: 420px');
    expect(AUTHOR_HUB_HTML).not.toContain('ui-serif, Georgia');
    expect(AUTHOR_HUB_HTML).not.toContain('role="tablist"');
    expect(AUTHOR_HUB_HTML).not.toContain('data-tab="world"');
    expect(AUTHOR_HUB_HTML).toContain('@media (max-width: 360px)');
    expect(AUTHOR_HUB_HTML).not.toContain('overflow-x: auto');
  });

  it('groups all actions in three accessible sections and places chapter continuation first', () => {
    const sections = [
      ...AUTHOR_HUB_HTML.matchAll(
        /<section class="home-action-group" data-author-group="([^"]+)" aria-labelledby="([^"]+)">([\s\S]*?)<\/section>/g,
      ),
    ];
    expect(sections.map((match) => match[1])).toEqual([
      'writing',
      'continuity',
      'permissions',
    ]);
    expect(sections.map((match) => match[2])).toEqual([
      'home-group-writing',
      'home-group-continuity',
      'home-group-permissions',
    ]);
    for (const label of [
      'Sáng tác',
      'Kiểm tra &amp; hoàn thiện',
      'Quyền hạn AI',
    ]) {
      expect(AUTHOR_HUB_HTML).toContain(label);
    }
    expect(
      [...AUTHOR_HUB_HTML.matchAll(/data-author-action="([^"]+)"/g)].map(
        (match) => match[1],
      ),
    ).toEqual([
      'continue-chapter',
      'idea-to-story',
      'rewrite-vietnamese',
      'audit-story-graph',
      'audit-outline',
      'build-world-timeline',
    ]);
    expect(AUTHOR_HUB_HTML).toContain(
      'class="home-action home-action--primary"',
    );
    for (const id of [
      'continue-chapter',
      'idea-to-story',
      'rewrite-vietnamese',
      'audit-story-graph',
      'audit-outline',
      'build-world-timeline',
    ]) {
      expect(AUTHOR_HUB_HTML).toContain(`data-author-copy="${id}"`);
    }
    expect(AUTHOR_HUB_HTML).not.toContain('data-author-copy="grant-approve"');
    expect(AUTHOR_HUB_HTML).not.toContain(
      'data-author-copy="grant-soft-delete"',
    );
    expect(AUTHOR_HUB_HTML).not.toContain(
      'data-author-copy="grant-rule-waiver"',
    );
    expect(AUTHOR_HUB_HTML).toContain('.home-action:focus-visible');
  });

  it('contains syntactically valid inline application JavaScript', () => {
    const script = AUTHOR_HUB_HTML.match(/<script>([\s\S]*)<\/script>/)?.[1];
    expect(script).toBeDefined();
    expect(() => new Script(script!)).not.toThrow();
  });

  it('keeps the legacy scoped projection for compatible callers', () => {
    const snapshot = buildAuthorHubProjectData(
      {
        knowledgeVersion: 'kv_43',
        project: { id: 'project-id', slug: 'project', name: 'Project' },
        canonLocks: [{ id: 'canon-1' }],
        activeOutline: { id: 'outline-1' },
        outlineSufficiency: { readyForChapterMap: false },
        openThreads: [{ id: 'thread-1' }],
        warnings: ['warning'],
        responseBudget: { partial: false },
      },
      ['canon', 'outline', 'threads'],
    );

    expect(snapshot.enabledSections).toEqual(['canon', 'outline', 'threads']);
    expect(snapshot.data).toEqual({
      canonLocks: [{ id: 'canon-1' }],
      activeOutline: { id: 'outline-1' },
      outlineSufficiency: { readyForChapterMap: false },
      openThreads: [{ id: 'thread-1' }],
    });
    expect(snapshot.warnings).toEqual(['warning']);
  });

  it('keeps legacy supplemental fields without changing section selection', () => {
    const snapshot = buildAuthorHubProjectData({}, [], {
      storyProgress: { latestApprovedChapter: null },
      pendingReviews: { reviews: [] },
      chapters: { items: [] },
      currentChapter: undefined,
    });

    expect(snapshot.enabledSections).toEqual([]);
    expect(snapshot.data).toEqual({
      storyProgress: { latestApprovedChapter: null },
      pendingReviews: { reviews: [] },
      chapters: { items: [] },
    });
  });
});
