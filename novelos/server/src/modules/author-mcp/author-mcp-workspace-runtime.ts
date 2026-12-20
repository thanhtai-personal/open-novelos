import { AUTHOR_WORKSPACE_COPY } from '@server/root/modules/author-mcp/author-mcp-workspace-copy';

export const AUTHOR_WORKSPACE_RUNTIME = `
    (() => {
      const host = window.openai;
      const boot = document.getElementById('workspace-boot');
      const live = document.getElementById('workspace-live-status');
      const record = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      const array = (value) => Array.isArray(value) ? value : [];
      const text = (value, fallback = '') => typeof value === 'string' && value.trim() ? value.trim() : fallback;
      const messages = ${JSON.stringify(AUTHOR_WORKSPACE_COPY)};
      const normalizeLocale = (value) => text(value, 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
      let locale = normalizeLocale(document.documentElement.lang);
      let lastFocusedElement = null;

      function t(key) {
        return text(record(messages[locale])[key], text(record(messages.vi)[key], key));
      }

      function applyLocale(value) {
        locale = normalizeLocale(value);
        document.documentElement.lang = locale;
        if (typeof document.querySelectorAll === 'function') {
          for (const node of document.querySelectorAll('[data-workspace-copy]')) {
            const key = text(record(node.dataset).workspaceCopy);
            if (key) node.textContent = t(key);
          }
        }
        if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent('novelos:localechange', { detail: { locale } }));
        }
        return locale;
      }

      function formatNumber(value, options = {}) {
        const numeric = Number(value);
        return Number.isFinite(numeric)
          ? new Intl.NumberFormat(locale, record(options)).format(numeric)
          : '—';
      }

      function formatDate(value, options = {}) {
        const date = value instanceof Date ? value : new Date(value);
        return Number.isFinite(date.getTime())
          ? new Intl.DateTimeFormat(locale, record(options)).format(date)
          : '—';
      }

      function formatDuration(value) {
        const milliseconds = Number(value);
        if (!Number.isFinite(milliseconds)) return '—';
        const minutes = Math.max(0, Math.round(milliseconds / 60000));
        if (minutes < 60) {
          return new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'long' }).format(minutes);
        }
        const hours = Math.round(minutes / 60);
        return new Intl.NumberFormat(locale, { style: 'unit', unit: 'hour', unitDisplay: 'long' }).format(hours);
      }

      function statusLabel(value) {
        const keys = {
          RUNNING: 'statusRunning',
          INTERRUPTED: 'statusInterrupted',
          COMPLETED: 'statusCompleted',
          FAILED: 'statusFailed',
          CANCELLED: 'statusCancelled',
        };
        return t(keys[text(value).toUpperCase()] || 'statusUnknown');
      }

      function setText(target, value, fallback = '') {
        if (!target) return '';
        const resolved = text(value, fallback);
        target.textContent = resolved;
        return resolved;
      }

      function setStatus(message, kind = 'info') {
        if (!live) return;
        live.textContent = text(message, '');
        live.dataset.kind = kind;
        live.hidden = !live.textContent;
      }

      function renderState(target, options = {}) {
        if (!target) return null;
        const state = record(options);
        const kind = text(state.kind, 'empty');
        const wrapper = document.createElement('section');
        wrapper.className = 'workspace-state workspace-state-' + kind;
        wrapper.dataset.workspaceState = kind;
        wrapper.setAttribute('role', kind === 'error' || kind === 'unauthorized' ? 'alert' : 'status');
        const title = document.createElement('strong');
        setText(title, state.title, '');
        const message = document.createElement('p');
        setText(message, state.message, '');
        wrapper.append(title, message);
        if (typeof state.actionLabel === 'string' && typeof state.onAction === 'function') {
          const action = document.createElement('button');
          action.type = 'button';
          action.className = 'workspace-state-action';
          setText(action, state.actionLabel);
          action.addEventListener('click', state.onAction);
          wrapper.append(action);
        }
        target.replaceChildren(wrapper);
        return wrapper;
      }

      function showSystemState(stateHost, shell, options = {}) {
        if (!stateHost) return null;
        const state = record(options);
        const kind = text(state.kind, 'error');
        const copyKeys = record({
          loading: { title: 'systemLoadingTitle', message: 'systemLoadingMessage' },
          empty: { title: 'systemEmptyTitle', message: 'systemEmptyMessage' },
          error: { title: 'systemErrorTitle', message: 'systemErrorMessage', actionLabel: 'systemErrorAction' },
          unauthorized: { title: 'systemUnauthorizedTitle', message: 'systemUnauthorizedMessage', actionLabel: 'systemUnauthorizedAction' },
          unsupported: { title: 'systemUnsupportedTitle', message: 'systemUnsupportedMessage', actionLabel: 'systemUnsupportedAction' },
        })[kind] || {};
        const rendered = renderState(stateHost, {
          kind,
          title: text(state.title, t(copyKeys.title)),
          message: text(state.message, t(copyKeys.message)),
          actionLabel: text(state.actionLabel, t(copyKeys.actionLabel)),
          onAction: state.onAction,
        });
        stateHost.hidden = false;
        if (shell) {
          shell.hidden = true;
          setBusy(shell, false);
        }
        return rendered;
      }

      function clearSystemState(stateHost, shell) {
        if (stateHost) {
          stateHost.replaceChildren();
          stateHost.hidden = true;
        }
        if (shell) shell.hidden = false;
      }

      async function callTool(name, args = {}) {
        if (!host || typeof host.callTool !== 'function') {
          setStatus(t('toolUnavailable'), 'error');
          throw new Error('WORKSPACE_TOOL_UNAVAILABLE');
        }
        setStatus(t('working'));
        try {
          const result = await host.callTool(name, args);
          setStatus('');
          return record(result && result.structuredContent ? result.structuredContent : result);
        } catch (error) {
          setStatus(t('actionFailed'), 'error');
          throw error;
        }
      }

      function sendFollowUp(prompt) {
        if (!host || typeof host.sendFollowUpMessage !== 'function') {
          setStatus(t('followUpUnavailable'), 'error');
          return false;
        }
        host.sendFollowUpMessage({ prompt: text(prompt), scrollToBottom: true });
        return true;
      }

      function setState(modelContent, privateContent) {
        if (!host || typeof host.setWidgetState !== 'function') return false;
        host.setWidgetState({
          modelContent: JSON.stringify(record(modelContent)),
          privateContent: record(privateContent),
        });
        return true;
      }

      function rememberFocus(fallback) {
        const active = document.activeElement;
        lastFocusedElement =
          active && typeof active.focus === 'function' ? active : fallback || null;
        return lastFocusedElement;
      }

      function focusFirst(container, fallback) {
        if (!container) return false;
        const target =
          container.querySelector(
            '[autofocus], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ) || fallback;
        if (!target || typeof target.focus !== 'function') return false;
        target.focus();
        return true;
      }

      function focusableElements(container) {
        if (!container || typeof container.querySelectorAll !== 'function') return [];
        return Array.from(container.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter((item) => !item.hidden && item.getAttribute('aria-hidden') !== 'true');
      }

      function restoreFocus(fallback) {
        const target =
          lastFocusedElement && document.contains(lastFocusedElement)
            ? lastFocusedElement
            : fallback;
        lastFocusedElement = null;
        if (!target || typeof target.focus !== 'function') return false;
        target.focus();
        return true;
      }

      function openDialog(dialog, fallbackFocus) {
        if (!dialog) return false;
        rememberFocus(fallbackFocus);
        dialog.hidden = false;
        dialog.setAttribute('aria-hidden', 'false');
        const handler = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            closeDialog(dialog, fallbackFocus);
            return;
          }
          if (event.key !== 'Tab') return;
          const items = focusableElements(dialog);
          if (!items.length) {
            event.preventDefault();
            dialog.focus();
            return;
          }
          const first = items[0];
          const last = items[items.length - 1];
          const containsActive = typeof dialog.contains !== 'function' || dialog.contains(document.activeElement);
          if (!containsActive) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        };
        dialog.__novelosKeydownHandler = handler;
        dialog.addEventListener('keydown', handler);
        window.requestAnimationFrame(() => focusFirst(dialog, fallbackFocus));
        return true;
      }

      function closeDialog(dialog, fallbackFocus) {
        if (!dialog) return false;
        if (dialog.__novelosKeydownHandler) {
          dialog.removeEventListener('keydown', dialog.__novelosKeydownHandler);
          dialog.__novelosKeydownHandler = null;
        }
        dialog.setAttribute('aria-hidden', 'true');
        dialog.hidden = true;
        restoreFocus(fallbackFocus);
        return true;
      }

      function setCompactView(root, value) {
        if (!root) return false;
        const view = value === 'focus' ? 'focus' : 'list';
        root.dataset.compactView = view;
        const narrow = typeof window.matchMedia !== 'function' || window.matchMedia('(max-width: 680px)').matches;
        let active = null;
        for (const region of root.querySelectorAll('[data-compact-region]')) {
          const selected = region.dataset.compactRegion === view;
          region.hidden = narrow && !selected;
          region.setAttribute('aria-hidden', narrow && !selected ? 'true' : 'false');
          if (selected) active = region;
        }
        if (host && typeof host.setWidgetState === 'function') {
          const current = record(host.widgetState);
          let modelContent = {};
          try {
            modelContent = record(JSON.parse(text(current.modelContent, '{}')));
          } catch (_) {
            modelContent = {};
          }
          setState(
            { ...modelContent, compactView: view },
            { ...record(current.privateContent), compactView: view },
          );
        }
        if (narrow && active) window.requestAnimationFrame(() => focusFirst(active, active));
        return view;
      }

      function setBusy(target, busy) {
        if (!target) return;
        target.setAttribute('aria-busy', busy ? 'true' : 'false');
      }

      function hideBoot() {
        if (!boot) return;
        boot.setAttribute('aria-busy', 'false');
        boot.setAttribute('aria-hidden', 'true');
        window.setTimeout(() => { boot.hidden = true; }, 180);
      }

      let lastIntrinsicHeight = 0;
      let intrinsicHeightFrame = 0;
      let intrinsicHeightObserver = null;

      function notifyIntrinsicHeight() {
        if (!host || typeof host.notifyIntrinsicHeight !== 'function') return false;
        if (text(host.displayMode, 'inline') !== 'inline') return false;
        const html = document.documentElement;
        if (!html) return false;
        const originalHeight = html.style.height;
        let height = 0;
        try {
          html.style.height = 'max-content';
          height = Math.ceil(html.getBoundingClientRect().height);
        } finally {
          html.style.height = originalHeight;
        }
        if (!height || Math.abs(height - lastIntrinsicHeight) < 2) return false;
        lastIntrinsicHeight = height;
        host.notifyIntrinsicHeight(height);
        return true;
      }

      function scheduleIntrinsicHeight() {
        if (intrinsicHeightFrame) window.cancelAnimationFrame(intrinsicHeightFrame);
        intrinsicHeightFrame = window.requestAnimationFrame(() => {
          intrinsicHeightFrame = 0;
          notifyIntrinsicHeight();
        });
      }

      function observeIntrinsicHeight() {
        if (!host || typeof host.notifyIntrinsicHeight !== 'function') return false;
        if (typeof ResizeObserver === 'function' && document.body) {
          intrinsicHeightObserver = new ResizeObserver(scheduleIntrinsicHeight);
          intrinsicHeightObserver.observe(document.documentElement);
          intrinsicHeightObserver.observe(document.body);
        }
        window.addEventListener('openai:set_globals', scheduleIntrinsicHeight);
        scheduleIntrinsicHeight();
        return true;
      }

      window.addEventListener('openai:set_globals', (event) => {
        const globals = record(event && event.detail && event.detail.globals);
        applyLocale(text(globals.locale, document.documentElement.lang));
      }, { passive: true });

      window.novelosWorkspace = Object.freeze({
        record,
        array,
        text,
        get locale() { return locale; },
        t,
        applyLocale,
        formatNumber,
        formatDate,
        formatDuration,
        statusLabel,
        setText,
        renderState,
        showSystemState,
        clearSystemState,
        callTool,
        sendFollowUp,
        setState,
        setStatus,
        rememberFocus,
        focusFirst,
        focusableElements,
        restoreFocus,
        openDialog,
        closeDialog,
        setCompactView,
        setBusy,
        hideBoot,
      });
      window.requestAnimationFrame(() => {
        hideBoot();
        observeIntrinsicHeight();
      });
      applyLocale(locale);
    })();
`;
