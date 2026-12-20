export const OUTLINE_WORKSPACE_RUNTIME = `
  (() => {
    const host = window.openai;
    const ws = window.novelosWorkspace;
    const record = ws.record;
    const array = ws.array;
    const text = ws.text;
    const initial = record(host && host.toolOutput);
    const projectId = text(initial.projectId);
    const projectName = text(initial.projectName, 'NovelOS project');
    let selectedStableId = text(initial.selectedStableId);
    let data = {};
    let requestVersion = 0;
    let searchQuery = '';
    const statusFilters = new Set(['current']);
    const content = document.getElementById('outline-content');
    const systemState = document.getElementById('workspace-system-state');
    const tree = document.getElementById('outline-tree');
    const detail = document.getElementById('outline-detail');
    const primary = document.getElementById('outline-primary');
    document.getElementById('workspace-project-name').textContent = projectName;

    function unitKey(unit) {
      return text(unit.selectionId, text(unit.graphNodeId, text(unit.stableId)));
    }

    function units() {
      return array(record(data).units).map(record);
    }

    function presentation() {
      return record(record(data).presentation);
    }

    function selectedNode() {
      return record(presentation().selectedNode);
    }

    function activeActivity() {
      return array(record(data).activities)
        .map(record)
        .find((item) => item.status === 'RUNNING' || item.status === 'INTERRUPTED');
    }

    function persist() {
      ws.setState(
        { novelosSession: { projectId, projectName, activeSection: 'outline', selectedOutlineNodeId: selectedStableId || null } },
        { projectId, selectedStableId, activeSection: 'outline' },
      );
    }

    function renderState(target, title, message) {
      ws.renderState(target, { kind: 'empty', title, message });
    }

    function visibleUnits() {
      return units().filter((unit) => {
        const matchesStatus = statusFilters.has(text(unit.statusGroup, 'current'));
        const haystack = (text(unit.title) + ' ' + text(unit.summary) + ' ' + text(unit.description)).toLocaleLowerCase('vi');
        return matchesStatus && (!searchQuery || haystack.includes(searchQuery));
      });
    }

    function renderFilters() {
      const counts = record(record(record(data).projection).counts);
      document.querySelectorAll('[data-outline-filter]').forEach((button) => {
        const filter = button.dataset.outlineFilter;
        button.setAttribute('aria-pressed', statusFilters.has(filter) ? 'true' : 'false');
        if (filter === 'pending') button.hidden = Number(counts.pending || 0) === 0;
      });
      document.querySelectorAll('[data-outline-count]').forEach((node) => {
        node.textContent = String(Number(counts[node.dataset.outlineCount] || 0));
      });
      document.getElementById('outline-history').hidden =
        Number(counts.superseded || 0) + Number(counts.rejected || 0) === 0;
    }

    function renderTree() {
      tree.replaceChildren();
      const visible = visibleUnits();
      document.getElementById('outline-unit-count').textContent = visible.length + ' / ' + units().length + ' mục';
      if (!visible.length) {
        renderState(tree, searchQuery ? 'Không tìm thấy mục phù hợp' : 'Chưa có mục ở bộ lọc này', searchQuery ? 'Thử từ khóa hoặc bộ lọc khác.' : 'Chọn một trạng thái khác để xem dàn ý.');
        return;
      }
      const list = document.createElement('ul');
      list.className = 'tree-list';
      for (const unit of visible) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        const key = unitKey(unit);
        button.type = 'button';
        button.className = 'tree-node';
        button.dataset.nodeId = key;
        button.setAttribute('aria-current', key === selectedStableId ? 'true' : 'false');
        button.textContent = text(unit.title, 'Mục dàn ý');
        item.append(button);
        list.append(item);
      }
      tree.append(list);
    }

    function addFact(list, label, value) {
      const row = document.createElement('div');
      const key = document.createElement('span');
      const val = document.createElement('span');
      row.className = 'fact';
      key.textContent = label;
      val.textContent = text(value, '—');
      row.append(key, val);
      list.append(row);
    }

    function renderTechnicalDetails(node) {
      const list = document.querySelector('.workspace-technical-details dl');
      list.replaceChildren();
      const outline = record(record(data).outline);
      const projection = record(record(data).projection);
      const technical = [
        ['Stable ID', node.stableId],
        ['Graph node', node.graphNodeId],
        ['Owner', outline.id],
        ['Version', outline.version || projection.knowledgeVersion],
      ];
      for (const [label, value] of technical) {
        if (!text(value)) continue;
        const row = document.createElement('div');
        const key = document.createElement('dt');
        const val = document.createElement('dd');
        key.textContent = label;
        val.textContent = text(value);
        row.append(key, val);
        list.append(row);
      }
    }

    function renderDetail() {
      detail.replaceChildren();
      const view = presentation();
      const node = selectedNode();
      if (!Object.keys(node).length) {
        const missing = text(view.mode) === 'selection-missing';
        renderState(
          detail,
          missing ? 'Mục dàn ý không còn tồn tại' : 'Bắt đầu từ cấu trúc lớn',
          missing ? 'Dữ liệu đã thay đổi. Hãy chọn lại mục hiện hành.' : 'NovelOS sẽ tạo proposal đầu tiên để bạn review.',
        );
        renderTechnicalDetails({});
        return;
      }
      const card = document.createElement('article');
      const title = document.createElement('h2');
      const summary = document.createElement('p');
      const factsRoot = document.createElement('div');
      card.className = 'detail-card';
      factsRoot.className = 'facts';
      title.textContent = text(node.title, 'Mục dàn ý');
      summary.textContent = text(node.summary, text(node.description, 'Chưa có mô tả.'));
      const facts = [
        ['Loại', node.type || node.subtype],
        ['Trạng thái', ws.statusLabel(text(node.status, text(node.statusGroup)))],
        ['Phạm vi chương', node.chapterRange || node.chapterCoverage],
        ['Độ phủ', node.coverage || node.coverageLabel],
      ].filter((fact) => text(fact[1]));
      for (const fact of facts.slice(0, 4)) addFact(factsRoot, fact[0], fact[1]);
      card.append(title, summary, factsRoot);
      detail.append(card);
      renderTechnicalDetails(node);
    }

    function actionReason(mode, action) {
      if (mode === 'pending') return 'Proposal đang chờ quyết định; chỉnh sửa tiếp được thực hiện trong Review.';
      if (mode === 'historical') return 'Phiên bản này chỉ để tra cứu và không còn là nguồn hiện hành.';
      if (mode === 'owner-unresolved') return 'Story Graph có dàn ý hiện hành nhưng chưa xác định được owner workflow. Không tạo proposal trùng.';
      if (mode === 'activity') return 'Công việc hiện tại được giữ nguyên để bạn mở lại hoặc thử tiếp.';
      if (mode === 'selection-missing') return 'Chọn lại mục hiện hành để tránh thao tác nhầm dữ liệu đã đổi.';
      if (mode === 'empty') return 'Tạo proposal dàn ý đầu tiên từ dữ liệu dự án hiện tại.';
      if (action.id === 'validate_outline') return 'Độ phủ đã đủ để kiểm tra candidate trước bước chapter map.';
      return 'Refine phạm vi đang chọn dựa trên evidence hiện tại.';
    }

    function renderAction() {
      const view = presentation();
      const action = record(view.primaryAction);
      document.getElementById('outline-next-title').textContent = text(action.label, 'Chưa có thao tác');
      document.getElementById('outline-next-reason').textContent = text(view.readOnlyReason, actionReason(text(view.mode), action));
      primary.dataset.action = text(action.id);
      primary.textContent = text(action.label, 'Chưa có thao tác');
      primary.disabled = !text(action.id) || action.disabled === true;
      if (action.id === 'resolve_outline_authority') primary.setAttribute('aria-describedby', 'outline-next-reason');
      else primary.removeAttribute('aria-describedby');
    }

    function renderActivity() {
      const active = activeActivity();
      const strip = document.getElementById('outline-activity');
      strip.hidden = !active;
      if (!active) return;
      document.getElementById('outline-activity-status').textContent = active.status === 'INTERRUPTED' ? 'Có thể tiếp tục' : 'Đang chạy';
      document.getElementById('outline-activity-title').textContent = text(active.title, 'Công việc dàn ý');
      document.getElementById('outline-activity-detail').textContent = 'Công việc được lưu và có thể mở lại an toàn.';
    }

    function renderHeader() {
      const outline = record(record(data).outline);
      const projection = record(record(data).projection);
      const currentCount = Number(record(projection.counts).current || 0);
      document.getElementById('outline-title').textContent = text(outline.title, 'Dàn ý hiện tại');
      document.getElementById('outline-summary').textContent = currentCount ? currentCount + ' mục hiện hành' : 'Cấu trúc, độ phủ và refinement';
      document.getElementById('outline-status').textContent = Object.keys(outline).length ? ws.statusLabel(text(outline.status, 'CURRENT')) : currentCount ? 'Story Graph' : 'Chưa có';
    }

    function render(value) {
      ws.clearSystemState(systemState, content);
      data = record(value);
      const node = selectedNode();
      if (!selectedStableId && Object.keys(node).length) selectedStableId = unitKey(node);
      const selectedGroup = text(node.statusGroup);
      if (selectedGroup && selectedGroup !== 'current') statusFilters.add(selectedGroup);
      renderHeader();
      renderActivity();
      renderFilters();
      renderTree();
      renderDetail();
      renderAction();
      persist();
      ws.setBusy(content, false);
    }

    async function load() {
      if (!projectId) {
        ws.showSystemState(systemState, content, { kind: 'error', title: 'Thiếu project', message: 'Hãy chọn dự án qua cuộc trò chuyện NovelOS rồi mở lại không gian dàn ý. Không cần Author Hub.' });
        return;
      }
      const version = ++requestVersion;
      ws.showSystemState(systemState, content, { kind: 'loading' });
      ws.setBusy(content, true);
      try {
        const result = await ws.callTool('get_outline_workspace_data', { projectId, ...(selectedStableId ? { selectedStableId } : {}) });
        if (version === requestVersion) render(result);
      } catch (_) {
        if (version === requestVersion) ws.showSystemState(systemState, content, { kind: 'error', title: 'Không tải được dàn ý', message: 'Hãy thử làm mới.', actionLabel: 'Thử lại', onAction: load });
      }
    }

    async function sendOutlineAction(actionId) {
      const node = selectedNode();
      if (actionId === 'resolve_outline_authority') return;
      if (actionId === 'select_current') {
        selectedStableId = unitKey(units().find((unit) => text(unit.statusGroup) === 'current') || {});
        await load();
        return;
      }
      if (actionId === 'open_review') {
        ws.sendFollowUp('Gọi show_review_workspace cho projectId ' + projectId + (node.reviewId ? ', selectedReviewId ' + node.reviewId : '') + '.');
        return;
      }
      if (actionId === 'open_activity' || actionId === 'retry_activity') {
        const activity = activeActivity();
        ws.sendFollowUp('Mở lại công việc dàn ý cho projectId ' + projectId + (activity && activity.id ? ', activityId ' + activity.id : '') + '. Giữ nguyên target hiện tại và không tạo proposal mới.');
        return;
      }
      if (!['create_outline', 'refine_outline', 'validate_outline'].includes(actionId)) return;
      let activity = {};
      try {
        activity = await ws.callTool('start_author_activity', { projectId, kind: 'OUTLINE', title: actionId === 'validate_outline' ? 'Kiểm tra dàn ý' : 'Refine dàn ý', targetType: 'OUTLINE', ...(node.stableId ? { targetId: String(node.stableId) } : {}) });
      } catch (_) {}
      const operation = actionId === 'validate_outline' ? 'validateOutlineCandidate' : 'createOutlineProposal';
      ws.sendFollowUp('Tiếp tục ' + operation + ' cho projectId ' + projectId + (node.stableId ? ', selectedStableId ' + node.stableId : '') + (activity.id ? ', activityId ' + activity.id : '') + '. Đọc lại owner/version hiện tại, giữ lineage và không tự approve.');
    }

    tree.addEventListener('click', (event) => {
      const button = event.target.closest('[data-node-id]');
      if (!button) return;
      selectedStableId = button.dataset.nodeId;
      ws.setCompactView(content, 'focus');
      persist();
      load();
    });
    document.getElementById('outline-back').addEventListener('click', () => ws.setCompactView(content, 'list'));
    document.getElementById('outline-filters').parentElement.addEventListener('click', (event) => {
      const button = event.target.closest('[data-outline-filter]');
      if (!button) return;
      const filter = button.dataset.outlineFilter;
      if (statusFilters.has(filter)) statusFilters.delete(filter); else statusFilters.add(filter);
      renderFilters();
      renderTree();
    });
    document.getElementById('outline-search').addEventListener('input', (event) => {
      searchQuery = text(event.currentTarget.value).trim().toLocaleLowerCase('vi');
      renderTree();
    });
    primary.addEventListener('click', () => sendOutlineAction(primary.dataset.action));
    document.querySelector('[data-workspace-utility="refresh"]').addEventListener('click', load);
    document.querySelector('[data-workspace-utility="studio"]').addEventListener('click', (event) => {
      event.preventDefault();
      ws.sendFollowUp('Mở NovelOS Studio cho projectId ' + projectId + '.');
    });
    ws.setCompactView(content, 'list');
    load();
  })();
`;
