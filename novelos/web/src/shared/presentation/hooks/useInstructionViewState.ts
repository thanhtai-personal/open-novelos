import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";

const TOOLTIP_MARGIN = 12;
const TOOLTIP_GAP = 8;
const TOOLTIP_WIDTH = 288;

export function useInstructionViewState(tooltipText: string) {
  const [open, setOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({ left: TOOLTIP_MARGIN, top: TOOLTIP_MARGIN });
  const presence = useOverlayPresence(open);
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLSpanElement | null>(null);

  const positionTooltip = useCallback(() => {
    if (typeof window === "undefined" || !triggerRef.current) return;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const tooltipHeight = tooltipRef.current?.offsetHeight ?? 72;
    const left = Math.min(
      Math.max(TOOLTIP_MARGIN, triggerRect.right - TOOLTIP_WIDTH),
      Math.max(TOOLTIP_MARGIN, window.innerWidth - TOOLTIP_WIDTH - TOOLTIP_MARGIN),
    );
    const belowTop = triggerRect.bottom + TOOLTIP_GAP;
    const aboveTop = triggerRect.top - tooltipHeight - TOOLTIP_GAP;
    const top = belowTop + tooltipHeight + TOOLTIP_MARGIN <= window.innerHeight
      ? belowTop
      : Math.max(TOOLTIP_MARGIN, aboveTop);
    setTooltipPosition({ left, top });
  }, []);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (tooltipOpen) positionTooltip();
  }, [positionTooltip, tooltipOpen, tooltipText]);

  useEffect(() => {
    if (!tooltipOpen || typeof window === "undefined") return;
    const update = () => positionTooltip();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [positionTooltip, tooltipOpen]);

  return {
    open,
    setOpen,
    tooltipOpen,
    setTooltipOpen,
    tooltipPosition,
    presence,
    tooltipId,
    triggerRef,
    tooltipRef,
    positionTooltip,
  };
}
