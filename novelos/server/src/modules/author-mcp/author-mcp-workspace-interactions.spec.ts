import { Script } from 'node:vm';
import { AUTHOR_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-workspace-runtime';

type RuntimeEvent = {
  key: string;
  shiftKey?: boolean;
  preventDefault: () => void;
};

type RuntimeElement = {
  hidden: boolean;
  dataset: Record<string, string>;
  focus: () => void;
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | null;
  addEventListener: (
    name: string,
    listener: (event: RuntimeEvent) => void,
  ) => void;
  removeEventListener: (name: string) => void;
  querySelector: (selector: string) => RuntimeElement | null;
  querySelectorAll: (selector: string) => RuntimeElement[];
  contains: (target: unknown) => boolean;
};

function runtimeElement(active: { current: unknown }): RuntimeElement {
  const attributes: Record<string, string> = {};
  const listeners = new Map<string, (event: RuntimeEvent) => void>();
  const element: RuntimeElement = {
    hidden: false,
    dataset: {},
    focus: () => {
      active.current = element;
    },
    setAttribute: (name, value) => {
      attributes[name] = value;
    },
    getAttribute: (name) => attributes[name] ?? null,
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: (name) => {
      listeners.delete(name);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    contains: (target) =>
      [element, ...element.querySelectorAll('')].includes(
        target as RuntimeElement,
      ),
  };
  Object.assign(element, { listeners });
  return element;
}

describe('Author MCP workspace interactions', () => {
  it('contains dialog focus and persists the narrow list/focus view', () => {
    const active = { current: null as unknown };
    const trigger = runtimeElement(active);
    const first = runtimeElement(active);
    const last = runtimeElement(active);
    const firstFocus = jest.spyOn(first, 'focus');
    const lastFocus = jest.spyOn(last, 'focus');
    const triggerFocus = jest.spyOn(trigger, 'focus');
    const dialog = runtimeElement(active);
    dialog.hidden = true;
    dialog.querySelector = () => first;
    dialog.querySelectorAll = () => [first, last];
    const list = runtimeElement(active);
    const focus = runtimeElement(active);
    const focusTarget = runtimeElement(active);
    const focusTargetSpy = jest.spyOn(focusTarget, 'focus');
    list.dataset.compactRegion = 'list';
    focus.dataset.compactRegion = 'focus';
    focus.querySelector = () => focusTarget;
    const root = runtimeElement(active);
    root.querySelectorAll = () => [list, focus];
    const setWidgetState = jest.fn();
    const context = {
      window: {
        openai: {
          setWidgetState,
          widgetState: {
            modelContent: JSON.stringify({ projectId: 'project-1' }),
            privateContent: { selectedId: 'chapter-1' },
          },
        },
        requestAnimationFrame: (callback: () => void) => (callback(), 0),
        cancelAnimationFrame() {},
        addEventListener() {},
        setTimeout() {},
        matchMedia: () => ({ matches: true }),
      },
      document: {
        documentElement: {
          lang: 'vi',
          style: { height: '' },
          getBoundingClientRect: () => ({ height: 0 }),
        },
        body: runtimeElement(active),
        get activeElement() {
          return active.current;
        },
        contains: () => true,
        querySelectorAll: () => [],
        createElement: () => runtimeElement(active),
        getElementById: () => null,
      },
    };
    new Script(AUTHOR_WORKSPACE_RUNTIME).runInNewContext(context);
    const api = (context.window as unknown as Record<string, unknown>)
      .novelosWorkspace as {
      openDialog: (dialog: RuntimeElement, trigger: RuntimeElement) => boolean;
      setCompactView: (root: RuntimeElement, view: string) => string;
    };
    active.current = trigger;
    api.openDialog(dialog, trigger);
    const keydown = (
      dialog as unknown as {
        listeners: Map<string, (event: RuntimeEvent) => void>;
      }
    ).listeners.get('keydown');
    expect(firstFocus).toHaveBeenCalled();
    active.current = last;
    keydown?.({ key: 'Tab', preventDefault: jest.fn() });
    expect(firstFocus).toHaveBeenCalledTimes(2);
    active.current = first;
    keydown?.({ key: 'Tab', shiftKey: true, preventDefault: jest.fn() });
    expect(lastFocus).toHaveBeenCalled();
    keydown?.({ key: 'Escape', preventDefault: jest.fn() });
    expect(dialog.hidden).toBe(true);
    expect(triggerFocus).toHaveBeenCalled();

    expect(api.setCompactView(root, 'focus')).toBe('focus');
    expect(list.hidden).toBe(true);
    expect(list.getAttribute('aria-hidden')).toBe('true');
    expect(focus.hidden).toBe(false);
    expect(focusTargetSpy).toHaveBeenCalled();
    expect(setWidgetState).toHaveBeenCalledWith(
      expect.objectContaining({
        modelContent: JSON.stringify({
          projectId: 'project-1',
          compactView: 'focus',
        }),
        privateContent: { selectedId: 'chapter-1', compactView: 'focus' },
      }),
    );
  });
});
