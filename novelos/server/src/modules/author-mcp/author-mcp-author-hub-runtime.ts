import {
  AUTHOR_HUB_ACTIONS,
  AUTHOR_HUB_ACTION_PERMISSIONS,
  AUTHOR_HUB_COMBINED_PERMISSION_PROMPT,
  AUTHOR_HUB_REVOKE_PROMPTS,
} from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';

export { AUTHOR_HUB_ACTIONS } from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';

export function buildAuthorHubRuntime() {
  const prompts = Object.fromEntries(
    AUTHOR_HUB_ACTIONS.map((action) => [action.id, action.prompt]),
  );

  return `
    (() => {
      const workspace = window.novelosWorkspace;
      const prompts = ${JSON.stringify(prompts)};
      const combinedPermissionPrompt = ${JSON.stringify(AUTHOR_HUB_COMBINED_PERMISSION_PROMPT)};
      const permissionByAction = ${JSON.stringify(AUTHOR_HUB_ACTION_PERMISSIONS)};
      const revokePrompts = ${JSON.stringify(AUTHOR_HUB_REVOKE_PROMPTS)};

      // MCP Apps bridge (ChatGPT, Claude and other standard hosts). Hosts wait
      // for the ui/initialize handshake before delivering tool data. ChatGPT's
      // window.openai stays preferred when present; hosts without it (Claude)
      // use ui/notifications/tool-result, ui/message and tools/call instead.
      const parent = window.parent;
      const canBridge = !!(parent && parent !== window && typeof parent.postMessage === 'function' &&
          typeof window.addEventListener === 'function');
      let bridgeReady = false;
      let nextRequestId = 1;
      const pendingRequests = new Map();
      let onBridgeReady = null;
      let onToolOutput = null;
      function bridgeRequest(method, params, timeoutMs = 20000) {
        if (!canBridge) return Promise.reject(new Error('BRIDGE_UNAVAILABLE'));
        const id = nextRequestId++;
        return new Promise((resolve, reject) => {
          const timer = timeoutMs > 0 ? setTimeout(() => {
            pendingRequests.delete(id);
            reject(new Error('BRIDGE_TIMEOUT'));
          }, timeoutMs) : null;
          pendingRequests.set(id, { resolve, reject, timer });
          parent.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
        });
      }
      if (canBridge) {
        window.addEventListener('message', (event) => {
          const message = event && event.data;
          if (event.source !== parent || !message || message.jsonrpc !== '2.0') return;
          if (!message.method && pendingRequests.has(message.id)) {
            const entry = pendingRequests.get(message.id);
            pendingRequests.delete(message.id);
            if (entry.timer) clearTimeout(entry.timer);
            if (message.error) entry.reject(new Error(message.error.message || 'BRIDGE_ERROR'));
            else entry.resolve(message.result);
            return;
          }
          if (message.method === 'ui/notifications/tool-result' && message.params &&
              message.params.structuredContent && typeof message.params.structuredContent === 'object' &&
              onToolOutput) {
            onToolOutput(message.params.structuredContent);
          }
        });
        bridgeRequest('ui/initialize', {
          protocolVersion: '2026-01-26',
          appInfo: { name: 'NovelOS Author Hub', version: '1.0.0' },
          appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] },
        }, 0).then(() => {
          bridgeReady = true;
          parent.postMessage({
            jsonrpc: '2.0',
            method: 'ui/notifications/initialized',
            params: {},
          }, '*');
          if (onBridgeReady) onBridgeReady();
          reportSize();
          // Hosts that size the iframe from the app (Claude) need content
          // height updates; ChatGPT ignores the notification.
          if (typeof ResizeObserver === 'function' && document.documentElement) {
            new ResizeObserver(() => reportSize()).observe(document.documentElement);
          }
        }, () => {});
      }
      let lastReportedHeight = 0;
      function reportSize() {
        if (!canBridge || !bridgeReady || !document.documentElement) return;
        const height = Math.ceil(document.documentElement.scrollHeight);
        if (!height || height === lastReportedHeight) return;
        lastReportedHeight = height;
        parent.postMessage({
          jsonrpc: '2.0',
          method: 'ui/notifications/size-changed',
          params: { height },
        }, '*');
      }

      const status = document.getElementById('home-copy-status');
      const fallback = document.getElementById('home-copy-fallback');
      const fallbackText = document.getElementById('home-copy-fallback-text');
      let noticeVersion = 0;
      function notify(message, temporary = false) {
        const version = ++noticeVersion;
        if (!status) return;
        status.textContent = message;
        status.hidden = !message;
        if (temporary) setTimeout(() => {
          if (version === noticeVersion) notify('');
        }, 3000);
      }
      function legacyCopy(prompt) {
        if (typeof document.execCommand !== 'function' || !document.body) return false;
        const source = document.createElement('textarea');
        source.value = prompt;
        source.readOnly = true;
        source.setAttribute('aria-hidden', 'true');
        source.style.position = 'fixed';
        source.style.left = '-9999px';
        document.body.appendChild(source);
        try {
          source.focus();
          source.select();
          return document.execCommand('copy') === true;
        } catch (_) {
          return false;
        } finally {
          source.remove();
        }
      }
      async function copyPrompt(prompt) {
        if (fallback) fallback.hidden = true;
        notify('');
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(prompt);
            notify('Đã sao chép prompt. Bạn có thể dán và chỉnh sửa.', true);
            return;
          }
        } catch (_) {
          // ChatGPT can deny clipboard-write inside an embedded workspace.
        }
        if (legacyCopy(prompt)) {
          notify('Đã sao chép prompt. Bạn có thể dán và chỉnh sửa.', true);
          return;
        }
        if (fallback && fallbackText) {
          fallbackText.value = prompt;
          fallback.hidden = false;
          fallbackText.focus();
          fallbackText.select();
          notify('Chưa thể sao chép tự động. Nội dung đã được chọn để bạn nhấn Ctrl+C hoặc Cmd+C.');
        } else {
          notify('Không thể truy cập clipboard. Vui lòng thử lại.');
        }
      }
      const actionButtons = [...document.querySelectorAll('[data-author-action]')];
      const copyButtons = [...document.querySelectorAll('[data-author-copy]')];
      const grantedNodes = [...document.querySelectorAll('[data-author-granted]')];
      const permissionBoxes = [...document.querySelectorAll('[data-author-permission]')];
      const revokeButtons = [...document.querySelectorAll('[data-author-revoke]')];
      const permissionSubmit = document.querySelector('[data-author-permission-submit]');
      const permissionCopy = document.querySelector('[data-author-permission-copy]');
      const feedbackNodes = [...document.querySelectorAll('[data-author-feedback]')];
      let actionSubmitted = false;
      let permissionCopyBusy = false;
      let submittedPermissionIds = [];
      function selectedPermissionIds() {
        return permissionBoxes.filter((box) => box.checked && box.dataset.granted !== 'true')
          .map((box) => box.dataset.authorPermission);
      }
      function updatePermissionSubmit() {
        const unavailable = actionSubmitted || selectedPermissionIds().length === 0;
        if (permissionSubmit) permissionSubmit.disabled = unavailable;
        if (permissionCopy) permissionCopy.disabled = unavailable || permissionCopyBusy;
      }
      function feedbackFor(actionId) {
        return feedbackNodes.find((node) => node.dataset.authorFeedback === actionId);
      }
      function setFeedback(actionId, phase, message) {
        const node = feedbackFor(actionId);
        if (!node) return;
        node.hidden = !message;
        node.textContent = message;
        node.dataset.state = phase;
      }
      function setActionBusy(busy, actionId = '') {
        actionSubmitted = busy;
        for (const button of actionButtons) {
          button.disabled = busy;
          if (typeof button.setAttribute === 'function') {
            button.setAttribute('aria-busy', String(busy && button.dataset.authorAction === actionId));
          }
        }
        for (const box of permissionBoxes) box.disabled = busy || box.dataset.granted === 'true';
        if (permissionSubmit) permissionSubmit.setAttribute('aria-busy', String(busy && actionId === 'permissions'));
        updatePermissionSubmit();
      }
      function showGrants(permissions) {
        const active = new Set(permissions
          .filter((grant) => grant && Date.parse(grant.expiresAt) > Date.now())
          .map((grant) => grant.permission));
        for (const node of grantedNodes) {
          const id = node.dataset.authorGranted;
          const permission = permissionByAction[id];
          const granted = active.has(permission);
          node.hidden = !granted;
          const box = permissionBoxes.find((item) => item.dataset.authorPermission === id);
          if (box) {
            const wasGranted = box.dataset.granted === 'true';
            box.dataset.granted = String(granted);
            if (granted || wasGranted) box.checked = granted;
            box.disabled = actionSubmitted || granted;
          }
          if (granted && submittedPermissionIds.includes(id)) {
            setFeedback(id, 'sent', 'Quyền đã được cấp.');
          }
        }
        updatePermissionSubmit();
      }
      const host = window.openai;
      const projectSelect = document.getElementById('home-project-select');
      const projectHelp = document.getElementById('home-project-help');
      let projects = [];
      let projectId = '';
      function renderProjects() {
        if (!projectSelect) return;
        projectSelect.replaceChildren();
        if (!projects.length) {
          const option = document.createElement('option');
          option.value = '';
          option.textContent = 'Không có dự án khả dụng';
          projectSelect.appendChild(option);
          projectSelect.disabled = true;
          if (projectHelp) projectHelp.textContent = 'Không tìm thấy dự án có thể truy cập.';
          return;
        }
        if (!projectId) {
          const placeholder = document.createElement('option');
          placeholder.value = '';
          placeholder.textContent = 'Chọn dự án';
          projectSelect.appendChild(placeholder);
        }
        for (const project of projects) {
          const option = document.createElement('option');
          option.value = project.id;
          option.textContent = project.name;
          projectSelect.appendChild(option);
        }
        projectSelect.value = projectId;
        projectSelect.disabled = projects.length === 1;
        if (projectHelp) projectHelp.textContent = projects.length === 1
          ? 'Bạn chỉ có một dự án khả dụng.'
          : 'Các tác vụ bên dưới sẽ thực hiện trên dự án được chọn.';
      }
      function applyToolOutput(value) {
        const output = value && typeof value === 'object' ? value : {};
        projects = Array.isArray(output.projects) ? output.projects.filter((project) =>
          project && typeof project.id === 'string' && project.id &&
          typeof project.name === 'string'
        ) : [];
        // Keep the author's current choice when the host re-delivers the result.
        if (!projects.some((project) => project.id === projectId)) {
          projectId = projects.some((project) => project.id === output.selectedProjectId)
            ? output.selectedProjectId : (projects.length === 1 ? projects[0].id : '');
        }
        renderProjects();
      }
      applyToolOutput(host && host.toolOutput);
      function canCallTools() {
        return !!(host && typeof host.callTool === 'function') || (canBridge && bridgeReady);
      }
      function callServerTool(name, args) {
        if (host && typeof host.callTool === 'function') return host.callTool(name, args);
        return bridgeRequest('tools/call', { name, arguments: args });
      }
      function sendFollowUp(prompt) {
        if (host && typeof host.sendFollowUpMessage === 'function') {
          return host.sendFollowUpMessage({ prompt, scrollToBottom: true });
        }
        if (workspace && typeof workspace.sendFollowUp === 'function') return workspace.sendFollowUp(prompt);
        if (canBridge && bridgeReady) {
          return bridgeRequest('ui/message', {
            role: 'user',
            content: [{ type: 'text', text: prompt }],
          }).then((result) => !(result && result.isError));
        }
        return false;
      }
      if (projectSelect) {
        projectSelect.addEventListener('change', () => {
          if (!projects.some((project) => project.id === projectSelect.value)) return;
          projectId = projectSelect.value;
          for (const box of permissionBoxes) {
            box.checked = false;
            box.dataset.granted = 'false';
          }
          submittedPermissionIds = [];
          showGrants([]);
          void refreshPermissions();
          if (styleSearch) styleSearch.value = '';
          styles = [];
          selectedStyleId = '';
          renderCurrentStyle('Đang đọc giọng văn…');
          void refreshStyles();
        });
      }
      function promptForProject(prompt) {
        if (!projectId || !projects.some((project) => project.id === projectId)) return '';
        const project = projects.find((item) => item.id === projectId);
        return 'Tác giả đã chọn dự án "' + project.name + '" (projectId: ' + projectId +
          ') trong NovelOS Author Hub. Mọi thao tác phải dùng đúng projectId này, xác minh quyền qua API; không suy đoán dự án từ cuộc trò chuyện.\\n\\n' + prompt;
      }
      function selectedPermissionPrompt(ids) {
        if (ids.length === 1) return promptForProject(prompts[ids[0]]);
        const approveAndDelete = ids.length === 2 &&
          ids.includes('grant-approve') && ids.includes('grant-soft-delete');
        if (approveAndDelete) return promptForProject(combinedPermissionPrompt);
        return promptForProject('Tác giả đã chọn nhiều quyền rồi bấm Cấp quyền. Thực hiện lần lượt từng yêu cầu dưới đây; thành công một quyền không có nghĩa quyền khác đã thành công.\\n\\n' +
          ids.map((id) => prompts[id]).join('\\n\\n---\\n\\n'));
      }
      let permissionLoading = false;
      async function refreshPermissions() {
        if (permissionLoading) return;
        permissionLoading = true;
        try {
          if (!projectId || !canCallTools()) return;
          const requestedProjectId = projectId;
          const response = await callServerTool('get_author_hub_permission_status', { projectId: requestedProjectId });
          const result = response && response.structuredContent ? response.structuredContent : response;
          if (requestedProjectId === projectId) showGrants(Array.isArray(result.permissions) ? result.permissions : []);
        } catch (_) {
          showGrants([]);
        } finally {
          permissionLoading = false;
        }
      }
      // Primary writing voice (project Style Profile). Selection is an
      // author click on this app-only picker; the model cannot call it.
      const styleSearch = document.getElementById('home-style-search');
      const styleList = document.getElementById('home-style-list');
      const styleHelp = document.getElementById('home-style-help');
      const styleCurrent = document.getElementById('home-style-current');
      const styleCurrentName = document.getElementById('home-style-current-name');
      const styleCurrentSummary = document.getElementById('home-style-current-summary');
      const defaultStyleHelp = styleHelp ? styleHelp.textContent : '';
      let styles = [];
      let selectedStyleId = '';
      let stylesProjectId = '';
      let styleLoading = false;
      let styleSelecting = false;
      let styleError = '';
      function foldText(value) {
        return String(value || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
          .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
      }
      // Surface the host/server reason so a failed call can be diagnosed.
      function toolErrorText(error, response) {
        const content = response && Array.isArray(response.content) ? response.content : [];
        const text = content.map((part) => part && typeof part.text === 'string' ? part.text : '').join(' ').trim();
        const message = text || (error && error.message ? String(error.message) : '');
        return message ? message.slice(0, 240) : 'không rõ lý do';
      }
      function setStyleHelp(message) {
        if (styleHelp) styleHelp.textContent = message || defaultStyleHelp;
      }
      function renderCurrentStyle(message) {
        const current = styles.find((style) => style.id === selectedStyleId);
        if (styleCurrent) styleCurrent.dataset.state = current ? 'selected' : 'empty';
        if (styleCurrentName) {
          styleCurrentName.textContent = message || (current ? current.name : 'Chưa chọn giọng văn chính');
        }
        if (styleCurrentSummary) {
          styleCurrentSummary.textContent = message ? '' : (current
            ? current.summary
            : 'AI sẽ bám chỉ dẫn của bạn và văn bản đã được chấp nhận cho tới khi bạn chọn.');
        }
      }
      function renderStyles() {
        if (!styleList) return;
        styleList.replaceChildren();
        const query = foldText(styleSearch ? styleSearch.value.trim() : '');
        const visible = styles.filter((style) =>
          !query || foldText(style.name + ' ' + style.summary).includes(query));
        if (styleSearch) styleSearch.disabled = !projectId || styleLoading || !styles.length;
        for (const style of visible) {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'home-style-option';
          button.dataset.styleId = style.id;
          const active = style.id === selectedStyleId;
          button.setAttribute('aria-pressed', String(active));
          button.disabled = styleSelecting;
          const heading = document.createElement('span');
          heading.className = 'home-style-option-heading';
          const name = document.createElement('span');
          name.textContent = style.name;
          heading.appendChild(name);
          if (active) {
            const tag = document.createElement('span');
            tag.className = 'home-style-tag home-style-tag--active';
            tag.textContent = 'Đang dùng';
            heading.appendChild(tag);
          } else if (style.preset) {
            const tag = document.createElement('span');
            tag.className = 'home-style-tag home-style-tag--preset';
            tag.textContent = 'Mẫu sẵn';
            heading.appendChild(tag);
          }
          button.appendChild(heading);
          if (style.summary) {
            const summary = document.createElement('span');
            summary.className = 'home-style-option-summary';
            summary.textContent = style.summary;
            button.appendChild(summary);
          }
          button.addEventListener('click', () => { void selectStyle(style.id); });
          item.appendChild(button);
          styleList.appendChild(item);
        }
        if (styleError) setStyleHelp(styleError);
        else if (styleSelecting) setStyleHelp('Đang chọn giọng văn…');
        else if (!styleLoading && projectId && styles.length && !visible.length) {
          setStyleHelp('Không có giọng văn khớp với từ khóa.');
        } else setStyleHelp('');
      }
      async function refreshStyles(force = false) {
        if (styleLoading || styleSelecting) return;
        if (!projectId) {
          styles = [];
          selectedStyleId = '';
          stylesProjectId = '';
          renderCurrentStyle('Chọn dự án để xem giọng văn');
          renderStyles();
          return;
        }
        if (!canCallTools() || (!force && stylesProjectId === projectId)) return;
        const requestedProjectId = projectId;
        styleLoading = true;
        styleError = '';
        renderStyles();
        let response;
        try {
          response = await callServerTool('get_author_hub_styles', { projectId: requestedProjectId });
          if (response && response.isError) throw new Error('TOOL_ERROR');
          const result = response && response.structuredContent ? response.structuredContent : response;
          if (requestedProjectId !== projectId) return;
          styles = Array.isArray(result && result.styles) ? result.styles.filter((style) =>
            style && typeof style.id === 'string' && typeof style.name === 'string') : [];
          selectedStyleId = typeof result.selectedStyleId === 'string' ? result.selectedStyleId : '';
          stylesProjectId = requestedProjectId;
          renderCurrentStyle(styles.length ? '' : 'Dự án chưa có giọng văn nào');
        } catch (error) {
          if (requestedProjectId === projectId) {
            stylesProjectId = requestedProjectId;
            styleError = 'Không tải được danh sách giọng văn: ' + toolErrorText(error, response);
            renderCurrentStyle('Không đọc được giọng văn');
          }
        } finally {
          styleLoading = false;
          renderStyles();
          // The author switched project while this request was in flight.
          if (projectId && requestedProjectId !== projectId) void refreshStyles();
        }
      }
      async function selectStyle(styleId) {
        if (styleSelecting || styleLoading || !projectId || styleId === selectedStyleId) return;
        const style = styles.find((item) => item.id === styleId);
        if (!style) return;
        const requestedProjectId = projectId;
        styleSelecting = true;
        styleError = '';
        renderStyles();
        let response;
        try {
          response = await callServerTool('select_author_hub_style', { projectId: requestedProjectId, styleId });
          const result = response && response.structuredContent ? response.structuredContent : response;
          if (response && response.isError) throw new Error('SELECT_FAILED');
          if (requestedProjectId !== projectId) return;
          selectedStyleId = result && typeof result.selectedStyleId === 'string' ? result.selectedStyleId : styleId;
          renderCurrentStyle('');
          notify('Đã chọn giọng văn chính "' + style.name + '".', true);
        } catch (error) {
          if (requestedProjectId === projectId) styleError = 'Không chọn được giọng văn: ' + toolErrorText(error, response);
        } finally {
          styleSelecting = false;
          renderStyles();
        }
      }
      if (styleSearch) styleSearch.addEventListener('input', renderStyles);
      onToolOutput = (value) => {
        applyToolOutput(value);
        void refreshPermissions();
        void refreshStyles();
      };
      onBridgeReady = () => {
        void refreshPermissions();
        void refreshStyles();
      };
      if (canCallTools() || canBridge) {
        void refreshPermissions();
        void refreshStyles();
        setInterval(() => { void refreshPermissions(); }, 15000);
        if (typeof window.addEventListener === 'function') {
          window.addEventListener('focus', () => {
            void refreshPermissions();
            // The AI may change the selection in chat; reload on return.
            void refreshStyles(true);
          });
        }
      } else {
        renderCurrentStyle('Ứng dụng chat chưa cho phép đọc giọng văn');
      }
      for (const button of actionButtons) {
        button.addEventListener('click', () => {
          if (actionSubmitted || button.hidden) return;
          const actionId = button.dataset.authorAction;
          const prompt = promptForProject(prompts[actionId]);
          if (!prompt) {
            setFeedback(actionId, 'error', 'Chưa chọn dự án.');
            notify('Vui lòng chọn dự án trước khi thực hiện tác vụ.');
            return;
          }
          setActionBusy(true, actionId);
          setFeedback(actionId, 'sending', 'Đang gửi lệnh vào cuộc trò chuyện…');
          notify('Đang gửi tác vụ vào cuộc trò chuyện…');
          let submission;
          try {
            // Await the host acknowledgement, not the AI's later completion.
            // The shared workspace bridge returns only a synchronous boolean.
            submission = sendFollowUp(prompt);
            if (submission === false) throw new Error('FOLLOW_UP_UNAVAILABLE');
          } catch (_) {
            setActionBusy(false);
            setFeedback(actionId, 'error', 'Không gửi được. Nhấn để thử lại.');
            notify('Không thể gửi tác vụ. Vui lòng thử lại.');
            return;
          }
          void Promise.resolve(submission).then((result) => {
            if (result === false) throw new Error('FOLLOW_UP_REJECTED');
            setActionBusy(false);
            setFeedback(actionId, 'sent', 'Đã gửi vào cuộc trò chuyện. Theo dõi kết quả trong chat.');
            notify('Đã gửi lệnh; tiến độ xử lý hiển thị trong cuộc trò chuyện.', true);
          }).catch(() => {
            setActionBusy(false);
            setFeedback(actionId, 'error', 'Gửi thất bại. Nhấn để thử lại.');
            notify('Trợ lý chưa nhận được lệnh. Vui lòng thử lại.');
          });
        });
      }
      for (const box of permissionBoxes) box.addEventListener('change', updatePermissionSubmit);
      for (const button of revokeButtons) {
        button.addEventListener('click', () => {
          if (actionSubmitted || button.disabled) return;
          const id = button.dataset.authorRevoke;
          const prompt = promptForProject(revokePrompts[id]);
          if (!prompt) { notify('Vui lòng chọn dự án trước khi thu hồi quyền.'); return; }
          button.disabled = true;
          setFeedback(id, 'sending', 'Đang gửi yêu cầu thu hồi vào cuộc trò chuyện…');
          let submission;
          try {
            submission = sendFollowUp(prompt);
            if (submission === false) throw new Error('FOLLOW_UP_UNAVAILABLE');
          } catch (_) {
            button.disabled = false;
            setFeedback(id, 'error', 'Không gửi được yêu cầu thu hồi. Nhấn để thử lại.');
            return;
          }
          void Promise.resolve(submission).then((result) => {
            if (result === false) throw new Error('FOLLOW_UP_REJECTED');
            button.disabled = false;
            setFeedback(id, 'sent', 'Đã gửi yêu cầu thu hồi. Theo dõi kết quả trong chat.');
          }).catch(() => {
            button.disabled = false;
            setFeedback(id, 'error', 'Gửi thất bại. Nhấn Thu hồi để thử lại.');
          });
        });
      }
      if (permissionSubmit) permissionSubmit.addEventListener('click', () => {
        if (actionSubmitted) return;
        const ids = selectedPermissionIds();
        if (!ids.length) return;
        const prompt = selectedPermissionPrompt(ids);
        if (!prompt) {
          notify('Vui lòng chọn dự án trước khi cấp quyền.');
          return;
        }
        submittedPermissionIds = ids;
        setActionBusy(true, 'permissions');
        for (const id of ids) setFeedback(id, 'sending', 'Đang gửi lệnh vào cuộc trò chuyện…');
        notify('Đang gửi yêu cầu cấp quyền vào cuộc trò chuyện…');
        let submission;
        try {
          submission = sendFollowUp(prompt);
          if (submission === false) throw new Error('FOLLOW_UP_UNAVAILABLE');
        } catch (_) {
          setActionBusy(false);
          for (const id of ids) setFeedback(id, 'error', 'Không gửi được. Nhấn Cấp quyền để thử lại.');
          notify('Không thể gửi yêu cầu cấp quyền. Vui lòng thử lại.');
          return;
        }
        void Promise.resolve(submission).then((result) => {
          if (result === false) throw new Error('FOLLOW_UP_REJECTED');
          setActionBusy(false);
          for (const id of ids) setFeedback(id, 'sent', 'Đã gửi yêu cầu. Theo dõi kết quả trong chat.');
          notify('Đã gửi yêu cầu cấp quyền; kết quả hiển thị trong cuộc trò chuyện.', true);
        }).catch(() => {
          setActionBusy(false);
          for (const id of ids) setFeedback(id, 'error', 'Gửi thất bại. Nhấn Cấp quyền để thử lại.');
          notify('Trợ lý chưa nhận được yêu cầu cấp quyền. Vui lòng thử lại.');
        });
      });
      if (permissionCopy) permissionCopy.addEventListener('click', () => {
        if (permissionCopy.disabled) return;
        const ids = selectedPermissionIds();
        if (!ids.length) return;
        const prompt = selectedPermissionPrompt(ids);
        if (!prompt) { notify('Vui lòng chọn dự án trước khi sao chép.'); return; }
        permissionCopyBusy = true;
        updatePermissionSubmit();
        void copyPrompt(prompt).finally(() => {
          setTimeout(() => {
            permissionCopyBusy = false;
            updatePermissionSubmit();
          }, 1200);
        });
      });
      for (const button of copyButtons) {
        button.addEventListener('click', () => {
          if (button.disabled || button.hidden) return;
          const prompt = promptForProject(prompts[button.dataset.authorCopy]);
          if (!prompt) { notify('Vui lòng chọn dự án trước khi sao chép.'); return; }
          button.disabled = true;
          void copyPrompt(prompt).then(() => {
            setTimeout(() => { button.disabled = false; }, 1200);
          }, () => { button.disabled = false; });
        });
      }
      const closeCopy = document.querySelector('[data-author-copy-close]');
      if (closeCopy) closeCopy.addEventListener('click', () => {
        if (fallback) fallback.hidden = true;
        notify('');
      });
    })();
  `;
}
