export const REVIEW_WORKSPACE_RUNTIME = `
  (() => {
    const host = window.openai;
    const ws = window.novelosWorkspace;
    const record = ws.record;
    const array = ws.array;
    const text = ws.text;
    const initial = record(host && host.toolOutput);
    const projectId = text(initial.projectId);
    const projectName = text(initial.projectName, 'Dự án NovelOS');
    let selectedReviewId = text(initial.selectedReviewId);
    let data = {};
    let requestVersion = 0;
    let decisionPhase = 'idle';
    let confirmationKind = '';
    let successMessage = '';
    const content = document.getElementById('review-content');
    const systemState = document.getElementById('workspace-system-state');
    const list = document.getElementById('review-list');
    const focus = document.getElementById('review-focus');
    const evidenceRoot = document.getElementById('review-evidence');
    const conflict = document.getElementById('review-conflict');
    const actions = document.getElementById('review-actions');
    const approveButton = document.getElementById('review-approve');
    const rejectButton = document.getElementById('review-reject');
    const confirmationDialog = document.getElementById('review-confirmation');
    const confirmButton = document.getElementById('review-confirm');
    const cancelButton = document.getElementById('review-cancel');
    const nextButton = document.getElementById('review-next');
    const backWorkButton = document.getElementById('review-back-work');
    const refreshButton = document.querySelector('[data-workspace-utility="refresh"]');
    document.getElementById('review-project-name').textContent = projectName;

    function presentation() {
      return record(record(data).presentation);
    }

    function selectedSummary() {
      return record(record(data).selectedSummary);
    }

    function persist() {
      ws.setState(
        { novelosSession: { projectId, projectName, activeSection: 'review', selectedReviewId: selectedReviewId || null } },
        { projectId, selectedReviewId, activeSection: 'review' },
      );
    }

    function renderList() {
      list.replaceChildren();
      const items = array(record(data).queue).map(record);
      if (!items.length) {
        ws.renderState(list, { kind: 'empty', title: 'Không có thay đổi chờ duyệt', message: 'Các quyết định mới sẽ xuất hiện tại đây.' });
        return;
      }
      const root = document.createElement('ul');
      root.className = 'review-list';
      for (const item of items) {
        const row = document.createElement('li');
        const button = document.createElement('button');
        const title = document.createElement('strong');
        const meta = document.createElement('span');
        button.type = 'button';
        button.className = 'review-row';
        button.dataset.reviewId = text(item.reviewId);
        button.setAttribute('aria-current', item.reviewId === selectedReviewId ? 'true' : 'false');
        title.textContent = text(item.title, 'Thay đổi chờ duyệt');
        meta.textContent = text(item.reviewType, 'DOCUMENT') + (item.stale === true ? ' · cần làm mới' : '');
        button.append(title, meta);
        row.append(button);
        root.append(row);
      }
      list.append(root);
    }

    function fact(grid, label, value) {
      const cell = document.createElement('div');
      const key = document.createElement('span');
      const detail = document.createElement('strong');
      key.textContent = label;
      detail.textContent = value === undefined || value === null || value === '' ? 'Chưa có dữ liệu' : String(value);
      cell.append(key, detail);
      grid.append(cell);
    }

    function renderEvidenceCard(summary, evidence) {
      const card = document.createElement('article');
      const eyebrow = document.createElement('span');
      const title = document.createElement('h2');
      const summaryText = document.createElement('p');
      const grid = document.createElement('div');
      card.className = 'evidence-card';
      eyebrow.className = 'workspace-eyebrow';
      eyebrow.textContent = text(record(data).typeLabel, 'Tài liệu');
      title.textContent = text(summary.title, 'Thay đổi chờ duyệt');
      summaryText.textContent = text(summary.summary, 'Đọc bằng chứng và base trước khi quyết định.');
      grid.className = 'evidence-grid';
      fact(grid, 'Expected base', record(data).expectedBaseVersionId);
      fact(grid, 'Current base', record(data).currentActiveVersionId);
      card.append(eyebrow, title, summaryText, grid);
      if (text(evidence.proposedExcerpt)) {
        const excerpt = document.createElement('pre');
        excerpt.className = 'proposal-excerpt';
        excerpt.textContent = text(evidence.proposedExcerpt);
        card.append(excerpt);
      }
      evidenceRoot.append(card);
    }

    function renderEvidence() {
      evidenceRoot.replaceChildren();
      const view = presentation();
      const summary = selectedSummary();
      const evidence = record(record(data).evidence);
      if (decisionPhase === 'success') {
        ws.renderState(evidenceRoot, { kind: 'empty', title: successMessage, message: array(record(data).queue).length ? 'Chọn thay đổi tiếp theo trong hàng chờ.' : 'Không còn thay đổi nào chờ duyệt.' });
        return;
      }
      if (!Object.keys(summary).length || text(evidence.reviewId) !== text(summary.reviewId)) {
        const missing = record(data).selectionMissing === true;
        ws.renderState(evidenceRoot, { kind: 'empty', title: missing ? 'Thay đổi không còn trong hàng chờ' : 'Chọn một thay đổi', message: 'NovelOS chỉ tải bằng chứng của đúng thay đổi đang chọn.' });
        return;
      }
      renderEvidenceCard(summary, evidence);
      if (view.mode === 'stale') {
        conflict.hidden = false;
        conflict.textContent = 'Base đã thay đổi. Hãy làm mới bằng chứng; NovelOS sẽ không tự gộp hoặc áp dụng quyết định.';
      }
    }

    function renderTechnicalDetails(summary) {
      const root = document.querySelector('.workspace-technical-details dl');
      root.replaceChildren();
      for (const [label, value] of [
        ['Review ID', summary.reviewId],
        ['Proposal version', summary.targetVersionId],
      ]) {
        if (!text(value)) continue;
        const row = document.createElement('div');
        const key = document.createElement('dt');
        const detail = document.createElement('dd');
        key.textContent = label;
        detail.textContent = text(value);
        row.append(key, detail);
        root.append(row);
      }
    }

    function renderLocalPresentation() {
      const view = presentation();
      const evidenceReady = view.mode === 'evidence' && decisionPhase === 'idle';
      conflict.hidden = view.mode !== 'stale';
      actions.hidden = !evidenceReady;
      approveButton.disabled = !evidenceReady;
      rejectButton.disabled = !evidenceReady;
      const queue = array(record(data).queue);
      nextButton.hidden = decisionPhase !== 'success' || !queue.length;
      backWorkButton.hidden = queue.length > 0;
      document.getElementById('review-running').hidden = decisionPhase !== 'running';
      document.getElementById('review-status').textContent = decisionPhase === 'running'
        ? 'Đang áp dụng quyết định'
        : decisionPhase === 'success'
          ? 'Đã cập nhật hàng chờ'
          : view.mode === 'stale'
            ? 'Cần làm mới bằng chứng'
            : evidenceReady
              ? 'Sẵn sàng quyết định'
                : queue.length
                ? 'Chọn thay đổi'
                : 'Hàng chờ trống';
    }

    function render(value) {
      ws.clearSystemState(systemState, content);
      data = record(value);
      if (record(data).selectionMissing === true) selectedReviewId = '';
      else selectedReviewId = text(data.selectedReviewId, selectedReviewId);
      const queue = array(data.queue);
      document.getElementById('review-count').textContent = ws.formatNumber(queue.length) + ' chờ duyệt';
      document.getElementById('review-progress').textContent = queue.length ? 'Bằng chứng chỉ tải cho thay đổi đang chọn.' : 'Không có thay đổi chờ duyệt.';
      conflict.hidden = true;
      renderList();
      renderEvidence();
      renderTechnicalDetails(selectedSummary());
      renderLocalPresentation();
      persist();
      ws.setBusy(content, false);
    }

    async function load(silent) {
      if (!projectId) {
        ws.showSystemState(systemState, content, { kind: 'error', title: 'Thiếu dự án', message: 'Hãy chọn dự án qua cuộc trò chuyện NovelOS rồi mở lại Review. Không cần Author Hub.' });
        return;
      }
      const request = ++requestVersion;
      if (!silent) {
        ws.showSystemState(systemState, content, { kind: 'loading' });
        ws.setBusy(content, true);
      }
      try {
        const result = await ws.callTool('get_review_workspace_data', { projectId, ...(selectedReviewId ? { selectedReviewId } : {}) });
        if (request === requestVersion) render(result);
      } catch (_) {
        if (request === requestVersion && !silent) ws.showSystemState(systemState, content, { kind: 'error', title: 'Không tải được Review', message: 'Hãy thử làm mới.', actionLabel: 'Thử lại', onAction: () => load(false) });
      }
    }

    async function refreshQueue() {
      selectedReviewId = '';
      persist();
      await load(false);
    }

    function openConfirmation(kind, trigger) {
      if (decisionPhase !== 'idle' || presentation().mode !== 'evidence') return;
      confirmationKind = kind;
      const approve = kind === 'approve';
      document.getElementById('review-confirmation-title').textContent = approve ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối';
      document.getElementById('review-confirmation-copy').textContent = approve
        ? 'Bản mới sẽ trở thành nội dung hiện hành nếu base vẫn còn khớp.'
        : 'Bản hiện hành sẽ được giữ nguyên; lý do là tùy chọn.';
      document.getElementById('review-reason-group').hidden = approve;
      confirmButton.textContent = approve ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối';
      confirmButton.className = approve ? 'workspace-primary' : 'workspace-danger';
      ws.openDialog(confirmationDialog, trigger);
    }

    function closeConfirmation() {
      if (decisionPhase === 'running') return false;
      const trigger = confirmationKind === 'approve' ? approveButton : rejectButton;
      confirmationKind = '';
      return ws.closeDialog(confirmationDialog, trigger);
    }

    async function grantPermission(kind) {
      const result = kind === 'approve'
        ? record(await ws.callTool('grant_review_approval_permission', { projectId, permission: 'review.approve' }))
        : record(await ws.callTool('grant_author_action_permission', { projectId, permission: 'review.reject' }));
      if (result.granted !== true) throw new Error('PERMISSION_NOT_GRANTED');
    }

    async function getFreshEvidence(summary) {
      return record(await ws.callTool('getPendingReview', { projectId, payload: { reviewId: summary.reviewId } }));
    }

    function baseChanged(fresh) {
      return fresh.stale === true ||
        fresh.expectedBaseVersionId !== record(data).expectedBaseVersionId ||
        fresh.currentActiveVersionId !== record(data).currentActiveVersionId;
    }

    async function handleStaleBase() {
      decisionPhase = 'idle';
      confirmationKind = '';
      ws.setStatus('Base đã thay đổi. Không có quyết định nào được áp dụng.', 'error');
      await load(false);
    }

    async function confirmDecision() {
      if (decisionPhase !== 'idle') return;
      const kind = confirmationKind;
      const summary = selectedSummary();
      if ((kind !== 'approve' && kind !== 'reject') || !summary.reviewId) return;
      decisionPhase = 'running';
      confirmButton.disabled = true;
      cancelButton.disabled = true;
      ws.closeDialog(confirmationDialog, kind === 'approve' ? approveButton : rejectButton);
      renderLocalPresentation();
      try {
        await grantPermission(kind);
        const fresh = await getFreshEvidence(summary);
        if (baseChanged(fresh)) { await handleStaleBase(); return; }
        const reasonText = document.getElementById('review-reason').value.trim();
        const payload = kind === 'approve'
          ? { reviewId: summary.reviewId, expectedBaseVersionId: fresh.expectedBaseVersionId ?? null }
          : { reviewId: summary.reviewId, reasonCode: 'OTHER', ...(reasonText ? { reasonText } : {}) };
        await ws.callTool(kind === 'approve' ? 'approveReview' : 'rejectReview', { projectId, payload });
        successMessage = kind === 'approve' ? 'Đã phê duyệt thay đổi' : 'Đã từ chối thay đổi';
        await refreshQueue();
        decisionPhase = 'success';
        confirmationKind = '';
        renderEvidence();
        renderLocalPresentation();
        ws.setStatus(successMessage + '.');
      } catch (_) {
        decisionPhase = 'idle'; renderLocalPresentation();
        ws.setStatus('Quyết định chưa được áp dụng. Bằng chứng vẫn được giữ để bạn thử lại.', 'error');
      } finally {
        confirmButton.disabled = false;
        cancelButton.disabled = false;
      }
    }

    list.addEventListener('click', (event) => {
      const button = event.target.closest('[data-review-id]');
      if (!button || decisionPhase === 'running') return;
      decisionPhase = 'idle';
      successMessage = '';
      selectedReviewId = button.dataset.reviewId;
      ws.setCompactView(content, 'focus');
      persist();
      void load(false);
    });
    approveButton.addEventListener('click', () => openConfirmation('approve', approveButton));
    rejectButton.addEventListener('click', () => openConfirmation('reject', rejectButton));
    confirmButton.addEventListener('click', () => { void confirmDecision(); });
    cancelButton.addEventListener('click', closeConfirmation);
    confirmationDialog.querySelector('[data-workspace-dialog-close]').addEventListener('click', closeConfirmation);
    document.getElementById('review-back').addEventListener('click', () => ws.setCompactView(content, 'list'));
    document.getElementById('review-refresh-evidence').addEventListener('click', () => { if (decisionPhase === 'idle') void load(false); });
    nextButton.addEventListener('click', () => {
      const next = record(array(record(data).queue)[0]);
      if (!text(next.reviewId)) return;
      decisionPhase = 'idle';
      selectedReviewId = text(next.reviewId);
      persist();
      void load(false);
    });
    backWorkButton.addEventListener('click', () => ws.sendFollowUp('Tiếp tục công việc dự án NovelOS projectId ' + projectId + ' trong hội thoại, không mở Author Hub.'));
    refreshButton.addEventListener('click', () => { if (decisionPhase === 'idle') void refreshQueue(); });
    document.querySelector('[data-workspace-utility="studio"]').addEventListener('click', (event) => { event.preventDefault(); ws.sendFollowUp('Mở NovelOS Studio cho projectId ' + projectId + '.'); });
    ws.setCompactView(content, selectedReviewId ? 'focus' : 'list');
    void load(false);
  })();
`;
