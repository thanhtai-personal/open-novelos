import { Script } from 'node:vm';
import { REVIEW_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-review-workspace-runtime';

type Listener = (event?: { target?: RuntimeElement }) => void;

type RuntimeElement = {
  hidden: boolean;
  disabled: boolean;
  textContent: string;
  className: string;
  value: string;
  dataset: Record<string, string>;
  listeners: Map<string, Listener>;
  addEventListener: (name: string, listener: Listener) => void;
  querySelector: () => RuntimeElement;
  replaceChildren: () => void;
  append: (...children: RuntimeElement[]) => void;
  setAttribute: () => void;
  closest: () => RuntimeElement | null;
};

function element(): RuntimeElement {
  const value: RuntimeElement = {
    hidden: false,
    disabled: false,
    textContent: '',
    className: '',
    value: '',
    dataset: {},
    listeners: new Map(),
    addEventListener: (name, listener) => value.listeners.set(name, listener),
    querySelector: () => value,
    replaceChildren: () => undefined,
    append: () => undefined,
    setAttribute: () => undefined,
    closest: () => value,
  };
  return value;
}

const summary = {
  reviewId: 'review-1',
  targetVersionId: 'proposal-1',
  title: 'Chapter 12 revision',
};

const evidenceData = {
  queue: [summary],
  selectedReviewId: 'review-1',
  selectedSummary: summary,
  evidence: { reviewId: 'review-1', proposedExcerpt: 'Updated prose' },
  expectedBaseVersionId: 'base-1',
  currentActiveVersionId: 'base-1',
  stale: false,
  selectionMissing: false,
  typeLabel: 'Chapter',
  presentation: {
    mode: 'evidence',
    canApprove: true,
    canReject: true,
  },
};

function runtimeHarness(
  callTool: (name: string, args: unknown) => Promise<unknown>,
) {
  const elements = new Map<string, RuntimeElement>();
  const byId = (id: string) => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id)!;
  };
  const refresh = element();
  const studio = element();
  const technical = element();
  const statuses: Array<{ message: string; kind?: string }> = [];
  const ws = {
    record: (value: unknown) =>
      value && typeof value === 'object' && !Array.isArray(value) ? value : {},
    array: (value: unknown): unknown[] =>
      Array.isArray(value) ? Array.from(value as readonly unknown[]) : [],
    text: (value: unknown, fallback = '') =>
      typeof value === 'string' ? value : fallback,
    formatNumber: (value: number) => String(value),
    setState: jest.fn(),
    renderState: jest.fn(),
    clearSystemState: jest.fn(),
    setBusy: jest.fn(),
    showSystemState: jest.fn(),
    setCompactView: jest.fn(),
    openDialog: jest.fn(),
    closeDialog: jest.fn(),
    sendFollowUp: jest.fn(),
    setStatus: (message: string, kind?: string) =>
      statuses.push({ message, kind }),
    callTool,
  };
  const document = {
    getElementById: byId,
    createElement: () => element(),
    querySelector: (selector: string) => {
      if (selector.includes('refresh')) return refresh;
      if (selector.includes('studio')) return studio;
      if (selector.includes('technical')) return technical;
      return element();
    },
  };
  const context = {
    window: {
      openai: {
        toolOutput: {
          projectId: 'project-1',
          projectName: 'NovelOS project',
          selectedReviewId: 'review-1',
        },
      },
      novelosWorkspace: ws,
    },
    document,
    Object,
    String,
    Array,
    Promise,
  };
  new Script(REVIEW_WORKSPACE_RUNTIME).runInNewContext(context);
  const fire = (id: string, name = 'click') =>
    byId(id).listeners.get(name)?.({ target: byId(id) });
  const flush = async (turns = 12) => {
    for (let index = 0; index < turns; index += 1) await Promise.resolve();
  };
  return { elements, fire, flush, statuses };
}

describe('Review workspace decision runtime', () => {
  it('stops before mutation when the freshly read base changed', async () => {
    const calls: string[] = [];
    let loadCount = 0;
    const harness = runtimeHarness(async (name) => {
      await Promise.resolve();
      calls.push(name);
      if (name === 'get_review_workspace_data') {
        loadCount += 1;
        return loadCount === 1
          ? evidenceData
          : {
              ...evidenceData,
              stale: true,
              currentActiveVersionId: 'base-2',
              presentation: {
                mode: 'stale',
                canApprove: false,
                canReject: false,
              },
            };
      }
      if (name === 'grant_review_approval_permission') {
        return { granted: true };
      }
      if (name === 'getPendingReview') {
        return {
          reviewId: 'review-1',
          expectedBaseVersionId: 'base-1',
          currentActiveVersionId: 'base-2',
        };
      }
      throw new Error(`Unexpected tool ${name}`);
    });
    await harness.flush();
    harness.fire('review-approve');
    harness.fire('review-confirm');
    await harness.flush();

    expect(calls).toEqual([
      'get_review_workspace_data',
      'grant_review_approval_permission',
      'getPendingReview',
      'get_review_workspace_data',
    ]);
    expect(calls).not.toContain('approveReview');
  });

  it('keeps evidence retryable when host confirmation rejects mutation', async () => {
    const calls: string[] = [];
    const harness = runtimeHarness(async (name) => {
      await Promise.resolve();
      calls.push(name);
      if (name === 'get_review_workspace_data') return evidenceData;
      if (name === 'grant_review_approval_permission') {
        return { granted: true };
      }
      if (name === 'getPendingReview') {
        return {
          reviewId: 'review-1',
          expectedBaseVersionId: 'base-1',
          currentActiveVersionId: 'base-1',
        };
      }
      if (name === 'approveReview') throw new Error('HOST_CANCELLED');
      throw new Error(`Unexpected tool ${name}`);
    });
    await harness.flush();
    harness.fire('review-approve');
    harness.fire('review-confirm');
    await harness.flush();

    expect(calls).toEqual([
      'get_review_workspace_data',
      'grant_review_approval_permission',
      'getPendingReview',
      'approveReview',
    ]);
    expect(harness.elements.get('review-actions')?.hidden).toBe(false);
    expect(harness.statuses.at(-1)).toMatchObject({ kind: 'error' });
  });

  it('ignores a second confirmation while permission is pending', async () => {
    let releasePermission: (value: unknown) => void = () => undefined;
    const permission = new Promise((resolve) => {
      releasePermission = resolve;
    });
    const calls: string[] = [];
    const harness = runtimeHarness(async (name) => {
      calls.push(name);
      if (name === 'get_review_workspace_data') return evidenceData;
      if (name === 'grant_review_approval_permission') return permission;
      if (name === 'getPendingReview') {
        return {
          reviewId: 'review-1',
          expectedBaseVersionId: 'base-1',
          currentActiveVersionId: 'base-1',
        };
      }
      if (name === 'approveReview') return { status: 'APPROVED' };
      throw new Error(`Unexpected tool ${name}`);
    });
    await harness.flush();
    harness.fire('review-approve');
    harness.fire('review-confirm');
    harness.fire('review-confirm');

    expect(
      calls.filter((name) => name === 'grant_review_approval_permission'),
    ).toHaveLength(1);
    releasePermission({ granted: true });
    await harness.flush(20);
  });
});
