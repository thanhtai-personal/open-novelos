import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { clampFloatingPosition } from "@/modules/help-assistant/presentation/floating-position.mjs";
import type { useHelpAssistant } from "@/modules/help-assistant/presentation/hooks/useHelpAssistant";

const FLOATING_MARGIN = 16;
type FloatingPosition = { left: number; top: number };
type DragState = FloatingPosition & {
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
};
type HelpState = ReturnType<typeof useHelpAssistant>;

export function useHelpAssistantUi(help: HelpState) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const positionRef = useRef<FloatingPosition | null>(null);
  const suppressClickRef = useRef(false);
  const [floatingPosition, setFloatingPosition] =
    useState<FloatingPosition | null>(null);
  const [dragging, setDragging] = useState(false);
  const [answerFaq, setAnswerFaq] = useState<HelpState["selected"]>(null);
  const [answerOpen, setAnswerOpen] = useState(false);

  useEffect(() => {
    if (answerFaq && !help.results.some((faq) => faq.id === answerFaq.id)) {
      setAnswerOpen(false);
    }
  }, [answerFaq, help.results]);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;
    const syncPosition = () => {
      const rect = button.getBoundingClientRect();
      const next = clampFloatingPosition(
        positionRef.current ?? {
          left: window.innerWidth - rect.width - FLOATING_MARGIN,
          top: window.innerHeight - rect.height - FLOATING_MARGIN,
        },
        { width: window.innerWidth, height: window.innerHeight },
        { width: rect.width, height: rect.height },
        FLOATING_MARGIN,
      );
      positionRef.current = next;
      setFloatingPosition(next);
    };
    syncPosition();
    window.addEventListener("resize", syncPosition);
    return () => window.removeEventListener("resize", syncPosition);
  }, []);

  function onLauncherClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickRef.current = false;
      return;
    }
    help.setOpen(true);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    const button = buttonRef.current;
    if (!drag || !button || drag.pointerId !== event.pointerId) return;
    const rect = button.getBoundingClientRect();
    const next = clampFloatingPosition(
      {
        left: drag.left + event.clientX - drag.startX,
        top: drag.top + event.clientY - drag.startY,
      },
      { width: window.innerWidth, height: window.innerHeight },
      { width: rect.width, height: rect.height },
      FLOATING_MARGIN,
    );
    if (
      Math.abs(event.clientX - drag.startX) > 4 ||
      Math.abs(event.clientY - drag.startY) > 4
    ) {
      drag.moved = true;
    }
    positionRef.current = next;
    setFloatingPosition(next);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    setDragging(false);
    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  }

  function selectAnswer(faq: NonNullable<HelpState["selected"]>) {
    help.select(faq.id);
    setAnswerFaq(faq);
    setAnswerOpen(true);
  }

  function finishClosingAnswer() {
    setAnswerFaq(null);
    help.clearSelection();
  }

  return {
    buttonRef,
    floatingPosition,
    dragging,
    answerFaq,
    answerOpen,
    onLauncherClick,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    selectAnswer,
    closeAnswer: () => setAnswerOpen(false),
    finishClosingAnswer,
  };
}
