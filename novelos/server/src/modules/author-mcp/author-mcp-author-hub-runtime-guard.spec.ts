import { Script } from 'node:vm';
import { AUTHOR_HUB_ACTIONS } from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';
import { buildAuthorHubRuntime } from '@server/root/modules/author-mcp/author-mcp-author-hub-runtime';

type Listener = () => void;

const TEST_PROJECT = { id: 'project-id', name: 'Test project' };

const ACTION_IDS = [
  'idea-to-story',
  'continue-chapter',
  'rewrite-vietnamese',
  'audit-outline',
  'audit-story-graph',
  'build-world-timeline',
] as const;
const PERMISSION_IDS = ['grant-approve', 'grant-soft-delete'] as const;

function actionElement(actionId: string) {
  const listeners = new Map<string, Listener>();
  return {
    dataset: { authorAction: actionId },
    disabled: false,
    hidden: false,
    listeners,
    addEventListener(name: string, listener: Listener) {
      listeners.set(name, listener);
    },
  };
}

function copyElement(actionId: string) {
  const listeners = new Map<string, Listener>();
  return {
    dataset: { authorCopy: actionId },
    disabled: false,
    hidden: false,
    listeners,
    addEventListener(name: string, listener: Listener) {
      listeners.set(name, listener);
    },
  };
}

function permissionElement(actionId: string) {
  const listeners = new Map<string, Listener>();
  return {
    dataset: { authorPermission: actionId, granted: 'false' },
    checked: false,
    disabled: false,
    listeners,
    addEventListener(name: string, listener: Listener) {
      listeners.set(name, listener);
    },
  };
}

function permissionSubmitElement() {
  const listeners = new Map<string, Listener>();
  return {
    disabled: true,
    listeners,
    setAttribute: jest.fn(),
    addEventListener(name: string, listener: Listener) {
      listeners.set(name, listener);
    },
  };
}

describe('Author Home action runtime', () => {
  it('initializes the MCP Apps view before accepting host tool data', async () => {
    const listeners = new Map<string, (event: unknown) => void>();
    const parent = { postMessage: jest.fn() };
    const window = {
      parent,
      novelosWorkspace: { sendFollowUp: jest.fn() },
      addEventListener: jest.fn(
        (name: string, listener: (event: unknown) => void) => {
          listeners.set(name, listener);
        },
      ),
      removeEventListener: jest.fn(),
    };
    new Script(buildAuthorHubRuntime()).runInNewContext({
      window,
      document: {
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
      },
      setInterval: () => 1,
      clearInterval: () => undefined,
    });

    const sentMessages = parent.postMessage.mock.calls as unknown[][];
    const initialize = sentMessages[0]?.[0] as {
      id: number;
      method: string;
      params: Record<string, unknown>;
    };
    expect(initialize).toMatchObject({
      jsonrpc: '2.0',
      method: 'ui/initialize',
      params: {
        protocolVersion: '2026-01-26',
        appInfo: { name: 'NovelOS Author Hub', version: '1.0.0' },
        appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] },
      },
    });
    expect(parent.postMessage).toHaveBeenCalledWith(initialize, '*');
    listeners.get('message')?.({
      source: {},
      data: { jsonrpc: '2.0', id: initialize.id, result: {} },
    });
    expect(parent.postMessage).toHaveBeenCalledTimes(1);
    listeners.get('message')?.({
      source: parent,
      data: {
        jsonrpc: '2.0',
        id: initialize.id,
        result: { hostCapabilities: {} },
      },
    });
    await Promise.resolve();
    expect(parent.postMessage).toHaveBeenLastCalledWith(
      { jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} },
      '*',
    );
  });

  it('sends one guarded follow-up prompt for each visible action', () => {
    const sendFollowUp = jest.fn();
    for (const actionId of ACTION_IDS) {
      const element = actionElement(actionId);
      new Script(buildAuthorHubRuntime()).runInNewContext({
        window: {
          openai: { toolOutput: { projects: [TEST_PROJECT] } },
          novelosWorkspace: { sendFollowUp },
        },
        document: {
          getElementById: () => null,
          querySelector: () => null,
          querySelectorAll: (selector: string) =>
            selector === '[data-author-action]' ? [element] : [],
        },
      });
      element.listeners.get('click')?.();
    }

    expect(sendFollowUp).toHaveBeenCalledTimes(6);
    const prompts = sendFollowUp.mock.calls.map(([prompt]) => String(prompt));
    expect(
      prompts.map((prompt, index) =>
        prompt.endsWith(AUTHOR_HUB_ACTIONS[index].prompt),
      ),
    ).toEqual(ACTION_IDS.map(() => true));
    expect(prompts[0]).toContain('projectId: project-id');
    expect(prompts[0]).toContain('LƯỢT ĐẦU: chỉ hỏi đúng một câu');
    expect(prompts[0]).toContain('Dựng dàn ý cuốn chiếu');
    expect(prompts[0]).toContain('proposal → validation → review');
    expect(prompts[1]).toContain('MỘT chương kế tiếp hợp lệ');
    expect(prompts[1]).toContain('toàn văn chương N−1');
    expect(prompts[1]).toContain('liên kết ACTIVE Story Graph');
    expect(prompts[1]).toContain('worldDelta');
    expect(prompts[1]).toContain('Critic');
    expect(prompts[1]).toContain('Reviser');
    expect(prompts[2]).toContain('novelos-vietnamese-native-prose');
    expect(prompts[2]).toContain('REWRITE');
    expect(prompts[3]).toContain('Danh sách P0/P1/P2');
    expect(prompts[4]).toContain('Hoàn thiện Story Graph');
    expect(prompts[4]).toContain('searchStoryGraph');
    expect(prompts[5]).toContain('inspect_character_projections');
    expect(prompts[5]).toContain('Nếu có đúng một lỗ hổng:');
    expect(prompts[5]).toContain('Nếu có từ hai lỗ hổng độc lập trở lên:');
  });

  it('submits only the first action even when another action is clicked immediately', () => {
    const elements = ACTION_IDS.map(actionElement);
    const sendFollowUp = jest.fn().mockReturnValue(true);
    new Script(buildAuthorHubRuntime()).runInNewContext({
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp },
      },
      document: {
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-action]' ? elements : [],
      },
    });

    elements[0].listeners.get('click')?.();
    elements[0].listeners.get('click')?.();
    elements[1].listeners.get('click')?.();

    expect(sendFollowUp).toHaveBeenCalledTimes(1);
    expect(elements.every((button) => button.disabled)).toBe(true);
  });

  it('allows retry when the host cannot accept the follow-up', () => {
    const button = actionElement('continue-chapter');
    const sendFollowUp = jest
      .fn()
      .mockReturnValueOnce(false)
      .mockReturnValue(true);
    new Script(buildAuthorHubRuntime()).runInNewContext({
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp },
      },
      document: {
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-action]' ? [button] : [],
      },
    });

    button.listeners.get('click')?.();
    expect(button.disabled).toBe(false);
    button.listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledTimes(2);
    expect(button.disabled).toBe(true);
  });
  it('shows sending status until the host acknowledges, then unlocks actions', async () => {
    const buttons = ACTION_IDS.map(actionElement);
    const feedbacks = ACTION_IDS.map((id) => ({
      dataset: { authorFeedback: id, state: '' },
      hidden: true,
      textContent: '',
    }));
    const status = { textContent: '', hidden: true };
    let acknowledge: (() => void) | undefined;
    const sendFollowUpMessage = jest.fn().mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          acknowledge = resolve;
        }),
    );
    new Script(buildAuthorHubRuntime()).runInNewContext({
      setTimeout: jest.fn(),
      window: {
        openai: {
          toolOutput: { projects: [{ id: 'p-1', name: 'Test project' }] },
          sendFollowUpMessage,
        },
        novelosWorkspace: { sendFollowUp: jest.fn() },
      },
      document: {
        getElementById: (id: string) =>
          id === 'home-copy-status' ? status : null,
        querySelector: () => null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-action]'
            ? buttons
            : selector === '[data-author-feedback]'
              ? feedbacks
              : [],
      },
    });
    buttons[1].listeners.get('click')?.();
    buttons[1].listeners.get('click')?.();
    expect(sendFollowUpMessage).toHaveBeenCalledTimes(1);
    expect(buttons.every((button) => button.disabled)).toBe(true);
    expect(feedbacks[1].dataset.state).toBe('sending');
    expect(feedbacks[1].textContent).toContain('Đang gửi');
    acknowledge?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(buttons.every((button) => !button.disabled)).toBe(true);
    expect(feedbacks[1].dataset.state).toBe('sent');
    expect(feedbacks[1].textContent).toContain('Đã gửi');
    expect(status.textContent).toContain('cuộc trò chuyện');
    buttons[0].listeners.get('click')?.();
    expect(sendFollowUpMessage).toHaveBeenCalledTimes(2);
  });

  it('shows a retryable error when async host dispatch is rejected', async () => {
    const button = actionElement('continue-chapter');
    const feedback = {
      dataset: { authorFeedback: 'continue-chapter', state: '' },
      hidden: true,
      textContent: '',
    };
    const sendFollowUpMessage = jest
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(undefined);
    new Script(buildAuthorHubRuntime()).runInNewContext({
      setTimeout: jest.fn(),
      window: {
        openai: {
          toolOutput: { projects: [{ id: 'p-1', name: 'Test project' }] },
          sendFollowUpMessage,
        },
      },
      document: {
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-action]'
            ? [button]
            : selector === '[data-author-feedback]'
              ? [feedback]
              : [],
      },
    });
    button.listeners.get('click')?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(button.disabled).toBe(false);
    expect(feedback.dataset.state).toBe('error');
    expect(feedback.textContent).toContain('thử lại');
    button.listeners.get('click')?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(sendFollowUpMessage).toHaveBeenCalledTimes(2);
    expect(feedback.dataset.state).toBe('sent');
  });

  it('copies the exact registered prompt for each regular action without sending a follow-up', async () => {
    const copies = ACTION_IDS.map(copyElement);
    const actions = ACTION_IDS.map(actionElement);
    const writeText = jest.fn().mockResolvedValue(undefined);
    const sendFollowUp = jest.fn();
    const status = { textContent: '', hidden: true };
    const fallback = { hidden: true };
    const fallbackText = { value: '', focus: jest.fn(), select: jest.fn() };
    new Script(buildAuthorHubRuntime()).runInNewContext({
      setTimeout: jest.fn(),
      navigator: { clipboard: { writeText } },
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp },
      },
      document: {
        getElementById: (id: string) =>
          ({
            'home-copy-status': status,
            'home-copy-fallback': fallback,
            'home-copy-fallback-text': fallbackText,
          })[id as 'home-copy-status'] ?? null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-copy]'
            ? copies
            : selector === '[data-author-action]'
              ? actions
              : [],
        querySelector: () => null,
      },
    });
    for (const item of copies) item.listeners.get('click')?.();
    await new Promise((resolve) => setImmediate(resolve));
    const copiedValues = writeText.mock.calls as string[][];
    expect(
      copiedValues.map(([value], index) =>
        value.endsWith(AUTHOR_HUB_ACTIONS[index].prompt),
      ),
    ).toEqual(ACTION_IDS.map(() => true));
    expect(sendFollowUp).not.toHaveBeenCalled();
    expect(status.textContent).toContain('Đã sao chép');
    expect(fallback.hidden).toBe(true);
    actions[0].listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledTimes(1);
  });

  it('guards repeated copy clicks until the clipboard write and brief feedback finish', async () => {
    let completeWrite: (() => void) | undefined;
    const writeText = jest.fn().mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          completeWrite = resolve;
        }),
    );
    const timers: Array<{ callback: () => void; delay: number }> = [];
    const copy = copyElement('continue-chapter');
    const status = { textContent: '', hidden: true };
    new Script(buildAuthorHubRuntime()).runInNewContext({
      setTimeout: (callback: () => void, delay: number) =>
        timers.push({ callback, delay }),
      navigator: { clipboard: { writeText } },
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp: jest.fn() },
      },
      document: {
        getElementById: (id: string) =>
          id === 'home-copy-status' ? status : null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-copy]' ? [copy] : [],
        querySelector: () => null,
      },
    });

    copy.listeners.get('click')?.();
    copy.listeners.get('click')?.();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(copy.disabled).toBe(true);
    completeWrite?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(status.hidden).toBe(false);
    expect(status.textContent).toContain('Đã sao chép');
    copy.listeners.get('click')?.();
    expect(writeText).toHaveBeenCalledTimes(1);
    timers.find((timer) => timer.delay === 1200)?.callback();
    expect(copy.disabled).toBe(false);
    copy.listeners.get('click')?.();
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('selects the unchanged prompt for manual copy if the host denies clipboard writes', async () => {
    const copy = copyElement('continue-chapter');
    const sendFollowUp = jest.fn();
    const status = { textContent: '', hidden: true };
    const fallback = { hidden: true };
    const fallbackText = { value: '', focus: jest.fn(), select: jest.fn() };
    const writeText = jest.fn().mockRejectedValue(new Error('NotAllowedError'));
    new Script(buildAuthorHubRuntime()).runInNewContext({
      setTimeout: jest.fn(),
      navigator: { clipboard: { writeText } },
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp },
      },
      document: {
        body: {},
        getElementById: (id: string) =>
          ({
            'home-copy-status': status,
            'home-copy-fallback': fallback,
            'home-copy-fallback-text': fallbackText,
          })[id as 'home-copy-status'] ?? null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-copy]' ? [copy] : [],
        querySelector: () => null,
      },
    });
    copy.listeners.get('click')?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(fallback.hidden).toBe(false);
    expect(fallbackText.value).toContain('projectId: project-id');
    expect(fallbackText.value).toContain(
      AUTHOR_HUB_ACTIONS.find((action) => action.id === 'continue-chapter')
        ?.prompt,
    );
    expect(fallbackText.focus).toHaveBeenCalledTimes(1);
    expect(fallbackText.select).toHaveBeenCalledTimes(1);
    expect(status.textContent).toContain('Ctrl+C');
    expect(sendFollowUp).not.toHaveBeenCalled();
  });

  it('sends only selected permissions after the grant button is pressed', async () => {
    const boxes = PERMISSION_IDS.map(permissionElement);
    const submit = permissionSubmitElement();
    const sendFollowUp = jest.fn().mockReturnValue(true);
    new Script(buildAuthorHubRuntime()).runInNewContext({
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp },
      },
      document: {
        getElementById: () => null,
        querySelector: (selector: string) =>
          selector === '[data-author-permission-submit]' ? submit : null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-permission]' ? boxes : [],
      },
    });
    boxes[0].checked = true;
    boxes[0].listeners.get('change')?.();
    expect(sendFollowUp).not.toHaveBeenCalled();
    expect(submit.disabled).toBe(false);
    submit.listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledTimes(1);
    expect(String(sendFollowUp.mock.calls[0][0])).toContain(
      'grant_review_approval_permission',
    );
    expect(String(sendFollowUp.mock.calls[0][0])).not.toContain(
      'grant_author_action_permission',
    );
    await new Promise((resolve) => setImmediate(resolve));

    boxes[1].checked = true;
    boxes[1].listeners.get('change')?.();
    submit.listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledTimes(2);
    const combinedPrompt = String(sendFollowUp.mock.calls[1][0]);
    expect(combinedPrompt).toContain('projectId: project-id');
    expect(combinedPrompt).toContain('grant_review_approval_permission');
    expect(combinedPrompt).toContain('grant_author_action_permission');
    expect(combinedPrompt).toContain(
      'Không tự gọi `approveReview` hay `softDeleteStoryRecord`',
    );
  });

  it('copies the prompt for the checked permissions from the grant controls', async () => {
    const boxes = PERMISSION_IDS.map(permissionElement);
    const submit = permissionSubmitElement();
    const copy = permissionSubmitElement();
    const writeText = jest.fn().mockResolvedValue(undefined);
    const sendFollowUp = jest.fn().mockReturnValue(true);
    const timers: Array<() => void> = [];
    new Script(buildAuthorHubRuntime()).runInNewContext({
      setTimeout: (callback: () => void) => {
        timers.push(callback);
      },
      navigator: { clipboard: { writeText } },
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp },
      },
      document: {
        getElementById: () => null,
        querySelector: (selector: string) =>
          selector === '[data-author-permission-submit]'
            ? submit
            : selector === '[data-author-permission-copy]'
              ? copy
              : null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-permission]' ? boxes : [],
      },
    });
    expect(copy.disabled).toBe(true);
    boxes[0].checked = true;
    boxes[0].listeners.get('change')?.();
    copy.listeners.get('click')?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(String(writeText.mock.calls[0][0])).toContain(
      'grant_review_approval_permission',
    );
    expect(String(writeText.mock.calls[0][0])).not.toContain(
      'grant_author_action_permission',
    );
    expect(sendFollowUp).not.toHaveBeenCalled();
    timers.pop()?.();

    boxes[0].checked = false;
    boxes[1].checked = true;
    boxes[1].listeners.get('change')?.();
    copy.listeners.get('click')?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(String(writeText.mock.calls[1][0])).toContain(
      'grant_author_action_permission',
    );
    expect(String(writeText.mock.calls[1][0])).not.toContain(
      'grant_review_approval_permission',
    );
    timers.pop()?.();

    boxes[0].checked = true;
    boxes[0].listeners.get('change')?.();
    copy.listeners.get('click')?.();
    await new Promise((resolve) => setImmediate(resolve));
    const combinedPrompt = String(writeText.mock.calls[2][0]);
    expect(combinedPrompt).toContain('grant_review_approval_permission');
    expect(combinedPrompt).toContain('grant_author_action_permission');
    expect(sendFollowUp).not.toHaveBeenCalled();
    submit.listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledWith(combinedPrompt);
  });

  it('keeps the permission selection available for retry when dispatch fails', () => {
    const box = permissionElement('grant-soft-delete');
    const submit = permissionSubmitElement();
    const sendFollowUp = jest
      .fn()
      .mockReturnValueOnce(false)
      .mockReturnValue(true);
    new Script(buildAuthorHubRuntime()).runInNewContext({
      window: {
        openai: { toolOutput: { projects: [TEST_PROJECT] } },
        novelosWorkspace: { sendFollowUp },
      },
      document: {
        getElementById: () => null,
        querySelector: (selector: string) =>
          selector === '[data-author-permission-submit]' ? submit : null,
        querySelectorAll: (selector: string) =>
          selector === '[data-author-permission]' ? [box] : [],
      },
    });
    box.checked = true;
    box.listeners.get('change')?.();
    submit.listeners.get('click')?.();
    expect(submit.disabled).toBe(false);
    expect(box.checked).toBe(true);
    submit.listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledTimes(2);
    expect(String(sendFollowUp.mock.calls[1][0])).toContain(
      'story.soft_delete',
    );
  });

  it('reflects only confirmed live grants and lets a revoked permission be selected again', async () => {
    const approve = permissionElement('grant-approve');
    const remove = permissionElement('grant-soft-delete');
    const submit = permissionSubmitElement();
    const permissionCopy = permissionSubmitElement();
    const approveGranted = {
      dataset: { authorGranted: 'grant-approve' },
      hidden: true,
    };
    const removeGranted = {
      dataset: { authorGranted: 'grant-soft-delete' },
      hidden: true,
    };
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    const permissionResponses = [
      { permissions: [] },
      { permissions: [{ permission: 'review.approve', expiresAt }] },
      {
        permissions: [
          { permission: 'review.approve', expiresAt },
          { permission: 'story.soft_delete', expiresAt },
        ],
      },
      { permissions: [] },
    ];
    const callTool = jest.fn((name: string) =>
      Promise.resolve(
        name === 'get_author_hub_styles'
          ? { styles: [], selectedStyleId: '' }
          : (permissionResponses.shift() ?? { permissions: [] }),
      ),
    );
    const sendFollowUp = jest.fn().mockReturnValue(true);
    let refresh: (() => void) | undefined;
    new Script(buildAuthorHubRuntime()).runInNewContext({
      setInterval: (callback: () => void) => {
        refresh = callback;
      },
      window: {
        openai: {
          toolOutput: {
            selectedProjectId: 'project-id',
            projects: [TEST_PROJECT],
          },
          callTool,
        },
        novelosWorkspace: { sendFollowUp },
        addEventListener: jest.fn(),
      },
      document: {
        getElementById: () => null,
        querySelector: (selector: string) =>
          selector === '[data-author-permission-submit]'
            ? submit
            : selector === '[data-author-permission-copy]'
              ? permissionCopy
              : null,
        querySelectorAll: (selector: string) =>
          (
            ({
              '[data-author-permission]': [approve, remove],
              '[data-author-granted]': [approveGranted, removeGranted],
            }) as Record<string, unknown[]>
          )[selector] ?? [],
      },
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(approve.checked).toBe(false);
    expect(submit.disabled).toBe(true);
    approve.checked = true;
    approve.listeners.get('change')?.();
    expect(submit.disabled).toBe(false);
    submit.listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledTimes(1);
    expect(remove.disabled).toBe(true);

    refresh?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(approve.checked).toBe(true);
    expect(approve.disabled).toBe(true);
    expect(permissionCopy.disabled).toBe(true);
    expect(approveGranted.hidden).toBe(false);
    expect(remove.checked).toBe(false);
    expect(remove.disabled).toBe(false);
    remove.checked = true;
    remove.listeners.get('change')?.();
    expect(permissionCopy.disabled).toBe(false);
    submit.listeners.get('click')?.();
    expect(sendFollowUp).toHaveBeenCalledTimes(2);

    refresh?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(remove.checked).toBe(true);
    expect(remove.disabled).toBe(true);
    expect(removeGranted.hidden).toBe(false);
    expect(submit.disabled).toBe(true);
    expect(permissionCopy.disabled).toBe(true);

    refresh?.();
    await new Promise((resolve) => setImmediate(resolve));
    expect(approveGranted.hidden).toBe(true);
    expect(removeGranted.hidden).toBe(true);
    expect(approve.checked).toBe(false);
    expect(remove.checked).toBe(false);
    expect(approve.disabled).toBe(false);
    expect(remove.disabled).toBe(false);
    expect(callTool).toHaveBeenCalledWith('get_author_hub_permission_status', {
      projectId: 'project-id',
    });
  });
});
