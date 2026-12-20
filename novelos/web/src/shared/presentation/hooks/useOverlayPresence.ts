import { useEffect, useState } from "react";

/**
 * Keeps an overlay mounted long enough to animate out, while delaying the
 * visible phase by one animation frame so the browser can interpolate the
 * opening transform/opacity instead of flashing the final state.
 */
export function useOverlayPresence(open: boolean, durationMs = 240) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    let frame = 0;
    let timer = 0;

    if (open) {
      setMounted(true);
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => setVisible(true));
      });
    } else {
      setVisible(false);
      timer = window.setTimeout(() => setMounted(false), durationMs);
    }

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      if (timer) window.clearTimeout(timer);
    };
  }, [durationMs, open]);

  return { mounted, visible };
}
