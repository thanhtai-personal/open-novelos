import { useEffect, useState } from "react";

export function useDeferredAssistantMount() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const idleWindow = window as Window & {
      requestIdleCallback?: (
        callback: IdleRequestCallback,
        options?: IdleRequestOptions,
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const requestIdle = idleWindow.requestIdleCallback;
    if (!requestIdle) {
      const timeout = window.setTimeout(() => setReady(true), 1_500);
      return () => window.clearTimeout(timeout);
    }

    const idleCallback = requestIdle.call(window, () => setReady(true), {
      timeout: 2_500,
    });
    return () => idleWindow.cancelIdleCallback?.(idleCallback);
  }, []);

  return ready;
}
