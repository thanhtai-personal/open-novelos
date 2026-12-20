import { buildAuthorWorkspaceLaunchPrompt } from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';

const REVIEW_LAUNCH_TEMPLATE = buildAuthorWorkspaceLaunchPrompt({
  workspace: 'review',
  projectId: '__PROJECT_ID__',
  targetId: '__TARGET_ID__',
});

const OUTLINE_LAUNCH_TEMPLATE = buildAuthorWorkspaceLaunchPrompt({
  workspace: 'outline',
  projectId: '__PROJECT_ID__',
});

export const CHAPTER_WORKSPACE_RUNTIME = `
  (() => {
    const host = window.openai;
    const ws = window.novelosWorkspace;
    const record = ws.record;
    const array = ws.array;
    const text = ws.text;
    const initial = record(host && host.toolOutput);
    const projectId = text(initial.projectId);
    const projectName = text(initial.projectName, 'Dự án NovelOS');
    const reviewLaunchTemplate = ${JSON.stringify(REVIEW_LAUNCH_TEMPLATE)};
    const outlineLaunchTemplate = ${JSON.stringify(OUTLINE_LAUNCH_TEMPLATE)};
    let selectedChapterId = text(initial.selectedChapterId);
    let page = Number.isFinite(initial.page) ? initial.page : 1;
    let data = {};
    let requestVersion = 0;
    let contentRequestVersion = 0;
    let loadedContentIdentity = '';
    let pollTimer = 0;
    let watchUntil = 0;
    const content = document.getElementById('chapter-content');
    const list = document.getElementById('chapter-list');
    const systemState = document.getElementById('workspace-system-state');
    const reader = document.getElementById('chapter-reader');
    const focusState = document.getElementById('chapter-focus-state');
    const prose = document.getElementById('chapter-prose');
    const primary = document.getElementById('chapter-primary');
    document.getElementById('chapter-project-name').textContent = projectName;

    function presentation() {
      return record(record(data).presentation);
    }

    function selectedChapter() {
      return record(presentation().selectedChapter);
    }

    function label(item) {
      return Number.isFinite(item.chapterNumber)
        ? 'Chương ' + item.chapterNumber
        : text(item.title, 'Chương');
    }

    function persist() {
      const chapter = selectedChapter();
      ws.setState(
        { novelosSession: { projectId, projectName, activeSection: 'chapters', currentChapter: Object.keys(chapter).length ? { id: chapter.id || null, chapterNumber: chapter.chapterNumber || null, title: chapter.title || null, status: chapter.versionKind || chapter.status || null } : null } },
        { projectId, selectedChapterId, page, activeSection: 'chapters' },
      );
    }

    function renderList() {
      list.replaceChildren();
      const items = array(record(data).items).map(record);
      if (!items.length) {
        ws.renderState(list, { kind: 'empty', title: 'Chưa có chương', message: 'Mở dàn ý để chuẩn bị chapter map trước.' });
        return;
      }
      const root = document.createElement('ul');
      root.className = 'chapter-list';
      for (const item of items) {
        const row = document.createElement('li');
        const button = document.createElement('button');
        const title = document.createElement('strong');
        const meta = document.createElement('span');
        button.type = 'button';
        button.className = 'chapter-row';
        button.dataset.chapterId = text(item.id);
        button.setAttribute('aria-current', item.id === selectedChapterId ? 'true' : 'false');
        title.textContent = text(item.title, label(item));
        meta.textContent = text(item.branchLabel, ws.statusLabel(text(item.status)));
        button.append(title, meta);
        row.append(button);
        root.append(row);
      }
      list.append(root);
    }

    function renderActivity() {
      const active = array(record(data).activities).map(record).find((item) =>
        (item.kind === 'CHAPTER_DRAFT' || item.kind === 'CHAPTER_REVISION') &&
        (item.status === 'RUNNING' || item.status === 'INTERRUPTED'));
      const strip = document.getElementById('chapter-activity');
      strip.hidden = !active;
      if (!active) return;
      document.getElementById('chapter-activity-status').textContent = active.status === 'INTERRUPTED' ? 'Có thể tiếp tục' : 'Đang chạy';
      document.getElementById('chapter-activity-title').textContent = text(active.title, 'Công việc chương');
    }

    function renderTechnicalDetails(chapter) {
      const root = document.querySelector('.workspace-technical-details dl');
      root.replaceChildren();
      const facts = [
        ['Chapter ID', chapter.id],
        ['Base version', chapter.baseVersionId],
        ['Owner revision', Number.isFinite(chapter.baseOwnerRevision) ? String(chapter.baseOwnerRevision) : ''],
      ];
      for (const [labelValue, detailValue] of facts) {
        if (!text(detailValue)) continue;
        const row = document.createElement('div');
        const key = document.createElement('dt');
        const value = document.createElement('dd');
        key.textContent = labelValue;
        value.textContent = text(detailValue);
        row.append(key, value);
        root.append(row);
      }
    }

    function actionExplanation(mode) {
      if (mode === 'pending-review') return 'Có bản mới chờ duyệt. Chọn “Xem bản chờ duyệt” để đọc evidence và quyết định trong Review.';
      if (mode === 'activity') return 'NovelOS đang theo dõi công việc này và sẽ không tạo yêu cầu trùng.';
      if (mode === 'stale') return 'Dữ liệu nền đã đổi hoặc không còn đầy đủ. Làm mới trước khi yêu cầu AI.';
      if (mode === 'next') return 'Số chương do tiến độ hiện tại của dự án cung cấp.';
      if (mode === 'unchapterized') return 'Dự án chưa có CURRENT chapter map. Manuscript lịch sử không được phục hồi thành hiện hành.';
      if (mode === 'registry') return 'Chọn một chương để đọc nội dung hiện hành.';
      return 'AI sẽ đọc lại đúng chương, nhánh và phiên bản nền trước khi tạo revision.';
    }

    function renderFocusState(mode, chapter) {
      focusState.replaceChildren();
      reader.hidden = !Object.keys(chapter).length;
      if (Object.keys(chapter).length) return;
      const copy = mode === 'next'
        ? ['Chương tiếp theo', 'Chuẩn bị từ tiến độ và dàn ý hiện hành; NovelOS không tự đặt tên chương.']
        : mode === 'unchapterized'
          ? ['Chưa có chương hiện hành', 'Hoàn thiện chapter map trong dàn ý trước khi viết chương.']
          : mode === 'stale'
            ? ['Chương không còn trong danh sách', 'Dữ liệu đã thay đổi. Hãy làm mới và chọn lại.']
            : ['Danh sách chương', 'Chọn một chương để đọc nội dung và làm việc với AI.'];
      ws.renderState(focusState, { kind: 'empty', title: copy[0], message: copy[1] });
    }

    function contentIdentity(chapter) {
      return 'CURRENT:' + text(chapter.id) + ':' + text(chapter.baseVersionId) + ':' + String(chapter.baseOwnerRevision ?? '');
    }

    async function loadSelectedContent(chapter, identity) {
      const request = ++contentRequestVersion;
      prose.setAttribute('aria-busy', 'true');
      prose.textContent = '';
      document.getElementById('chapter-prose-meta').textContent = 'Đang nạp bản hiện hành…';
      let assembled = typeof chapter.contentMd === 'string' ? chapter.contentMd : '';
      let nextOffset = typeof chapter.contentMd === 'string'
        ? (Number.isFinite(chapter.nextContentOffset) ? chapter.nextContentOffset : null)
        : 0;
      let expectedVersion = text(chapter.baseVersionId);
      try {
        while (nextOffset !== null) {
          const pageResult = record(await ws.callTool('get_chapter_content_page', {
            projectId,
            chapterId: String(chapter.id),
            source: 'CURRENT',
            contentOffset: nextOffset,
          }));
          if (request !== contentRequestVersion || identity !== loadedContentIdentity) return;
          const pageVersion = text(pageResult.baseVersionId);
          if (expectedVersion && pageVersion && expectedVersion !== pageVersion) throw new Error('CHAPTER_CONTENT_CHANGED');
          if (!expectedVersion) expectedVersion = pageVersion;
          assembled += text(pageResult.contentMd);
          nextOffset = Number.isFinite(pageResult.nextContentOffset) ? pageResult.nextContentOffset : null;
        }
        if (request !== contentRequestVersion || identity !== loadedContentIdentity) return;
        prose.textContent = assembled || 'Chương chưa có nội dung.';
        document.getElementById('chapter-prose-meta').textContent = 'Bản hiện hành · ' + ws.formatNumber(assembled.length) + ' ký tự';
      } catch (_) {
        if (request !== contentRequestVersion) return;
        loadedContentIdentity = '';
        prose.textContent = '';
        ws.renderState(focusState, { kind: 'error', title: 'Không tải đủ nội dung chương', message: 'Nội dung có thể đã đổi trong lúc tải. Hãy làm mới để đọc lại.' });
        reader.hidden = true;
      } finally {
        if (request === contentRequestVersion) prose.setAttribute('aria-busy', 'false');
      }
    }

    function renderFocus() {
      const view = presentation();
      const chapter = selectedChapter();
      const mode = text(view.mode, 'registry');
      renderFocusState(mode, chapter);
      document.getElementById('chapter-pending').hidden = mode !== 'pending-review';
      document.getElementById('chapter-action-copy').textContent = actionExplanation(mode);
      const action = record(view.primaryAction);
      primary.hidden = !text(action.id);
      primary.disabled = action.disabled === true;
      primary.dataset.action = text(action.id);
      primary.textContent = text(action.label, 'AI viết lại / sửa chương');
      if (!Object.keys(chapter).length) {
        document.getElementById('chapter-detail-eyebrow').textContent = '';
        document.getElementById('chapter-detail-title').textContent = mode === 'next' ? 'Chương tiếp theo' : 'Chương';
        renderTechnicalDetails({});
        return;
      }
      document.getElementById('chapter-detail-eyebrow').textContent = label(chapter);
      document.getElementById('chapter-detail-title').textContent = text(chapter.title, label(chapter));
      document.getElementById('chapter-detail-meta').textContent = [
        text(chapter.branchLabel),
        ws.statusLabel(text(chapter.status)),
      ].filter(Boolean).join(' · ');
      renderTechnicalDetails(chapter);
      const identity = contentIdentity(chapter);
      if (identity !== loadedContentIdentity) {
        loadedContentIdentity = identity;
        void loadSelectedContent(chapter, identity);
      }
    }

    function schedulePoll() {
      if (pollTimer) window.clearTimeout(pollTimer);
      if (presentation().mode === 'pending-review') {
        watchUntil = 0;
        return;
      }
      const running = array(record(data).activities).map(record).some((item) =>
        (item.kind === 'CHAPTER_DRAFT' || item.kind === 'CHAPTER_REVISION') && item.status === 'RUNNING');
      if (!running && Date.now() >= watchUntil) return;
      pollTimer = window.setTimeout(() => { void load(true); }, 2500);
    }

    function render(value) {
      ws.clearSystemState(systemState, content);
      data = record(value);
      const pageData = record(data.page);
      const progress = record(data.progress);
      const items = array(data.items);
      document.getElementById('chapter-page').textContent = 'Trang ' + String(Number.isFinite(pageData.page) ? pageData.page : 1);
      document.getElementById('chapter-progress').textContent = ws.formatNumber(Number.isFinite(pageData.total) ? pageData.total : items.length) + ' chương trong danh mục';
      document.getElementById('chapter-next').textContent = Number.isFinite(progress.nextSuggestedChapterNumber) ? 'Tiếp: Chương ' + progress.nextSuggestedChapterNumber : 'Theo trạng thái hiện tại';
      document.getElementById('chapter-prev').disabled = Number(pageData.page) <= 1;
      document.getElementById('chapter-next-page').disabled = Number(pageData.page) * Number(pageData.pageSize) >= Number(pageData.total);
      renderActivity();
      renderList();
      renderFocus();
      persist();
      ws.setBusy(content, false);
      schedulePoll();
    }

    async function load(silent) {
      if (!projectId) {
        ws.showSystemState(systemState, content, { kind: 'error', title: 'Thiếu dự án', message: 'Hãy chọn dự án qua cuộc trò chuyện NovelOS rồi mở lại không gian chương. Không cần Author Hub.' });
        return;
      }
      const request = ++requestVersion;
      if (!silent) {
        ws.showSystemState(systemState, content, { kind: 'loading' });
        ws.setBusy(content, true);
      }
      try {
        const result = await ws.callTool('get_chapter_workspace_data', { projectId, page, pageSize: 20, ...(selectedChapterId ? { selectedChapterId } : {}) });
        if (request === requestVersion) render(result);
      } catch (_) {
        if (request === requestVersion && !silent) ws.showSystemState(systemState, content, { kind: 'error', title: 'Không tải được chương', message: 'Hãy thử làm mới.', actionLabel: 'Thử lại', onAction: () => load(false) });
      }
    }

    function launchFromTemplate(template, targetId) {
      const prompt = template
        .replace('__PROJECT_ID__', projectId)
        .replace('__TARGET_ID__', text(targetId));
      ws.sendFollowUp(prompt);
    }

    async function launchCreative(action) {
      if (!host || typeof host.sendFollowUpMessage !== 'function') {
        ws.sendFollowUp('');
        return;
      }
      const view = presentation();
      if (view.canLaunchCreativeAction !== true) return;
      const chapter = selectedChapter();
      const isNext = action.id === 'prepare_next';
      if (!isNext && (!chapter.id || !chapter.baseVersionId || !Number.isFinite(chapter.baseOwnerRevision))) {
        ws.setStatus('Chương này thiếu phiên bản nền hiện tại; hãy làm mới trước khi yêu cầu AI.', 'error');
        return;
      }
      primary.disabled = true;
      let activity = {};
      try {
        activity = record(await ws.callTool('start_author_activity', {
          projectId,
          kind: isNext ? 'CHAPTER_DRAFT' : 'CHAPTER_REVISION',
          title: isNext ? action.label : 'Sửa ' + label(chapter),
          targetType: 'CHAPTER',
          ...(!isNext ? { targetId: String(chapter.id) } : {}),
        }));
      } catch (_) {
        primary.disabled = false;
        return;
      }
      const prompt = isNext
        ? 'Chuẩn bị chương ' + action.nextChapterNumber + ' cho projectId ' + projectId + (activity.id ? ', activityId ' + activity.id : '') + '. Đọc lại outline/current progress, thực hiện NovelOS chapter workflow và tạo createChapterDraft. Chỉ tạo bản chờ duyệt; không tự phê duyệt hoặc publish.'
        : 'Sửa chapterId ' + chapter.id + ' cho projectId ' + projectId + ', baseVersionId ' + chapter.baseVersionId + ', baseOwnerRevision ' + chapter.baseOwnerRevision + (activity.id ? ', activityId ' + activity.id : '') + '. Đọc lại CURRENT owner, thực hiện Critic → Reviser và tạo createRevision. Chỉ tạo bản chờ duyệt; không tự phê duyệt hoặc publish.';
      if (ws.sendFollowUp(prompt)) {
        ws.setStatus('Đã gửi yêu cầu sáng tác cho AI.');
        watchUntil = Date.now() + 180000;
        schedulePoll();
      }
    }

    async function handlePrimary() {
      const view = presentation();
      const action = record(view.primaryAction);
      if (action.id === 'open_current') {
        selectedChapterId = text(action.targetId);
        loadedContentIdentity = '';
        ws.setCompactView(content, 'focus');
        await load(false);
      } else if (action.id === 'refresh') {
        loadedContentIdentity = '';
        await load(false);
      } else if (action.id === 'open_review' && text(view.pendingReviewId)) {
        launchFromTemplate(reviewLaunchTemplate, view.pendingReviewId);
      } else if (action.id === 'open_outline') {
        launchFromTemplate(outlineLaunchTemplate, '');
      } else if (action.id === 'open_activity') {
        ws.sendFollowUp('Mở trạng thái công việc chương cho projectId ' + projectId + (action.targetId ? ', activityId ' + action.targetId : '') + '. Không tạo công việc mới.');
      } else {
        await launchCreative(action);
      }
    }

    list.addEventListener('click', (event) => {
      const button = event.target.closest('[data-chapter-id]');
      if (!button) return;
      selectedChapterId = button.dataset.chapterId;
      loadedContentIdentity = '';
      ws.setCompactView(content, 'focus');
      persist();
      void load(false);
    });
    document.getElementById('chapter-back').addEventListener('click', () => ws.setCompactView(content, 'list'));
    document.getElementById('chapter-prev').addEventListener('click', () => { if (page > 1) { page -= 1; selectedChapterId = ''; loadedContentIdentity = ''; ws.setCompactView(content, 'list'); void load(false); } });
    document.getElementById('chapter-next-page').addEventListener('click', () => { page += 1; selectedChapterId = ''; loadedContentIdentity = ''; ws.setCompactView(content, 'list'); void load(false); });
    primary.addEventListener('click', () => { void handlePrimary(); });
    document.querySelector('[data-workspace-utility="refresh"]').addEventListener('click', () => { loadedContentIdentity = ''; void load(false); });
    document.querySelector('[data-workspace-utility="studio"]').addEventListener('click', (event) => { event.preventDefault(); ws.sendFollowUp('Mở NovelOS Studio cho projectId ' + projectId + '.'); });
    window.addEventListener('beforeunload', () => { if (pollTimer) window.clearTimeout(pollTimer); });
    ws.setCompactView(content, selectedChapterId ? 'focus' : 'list');
    void load(false);
  })();
`;
