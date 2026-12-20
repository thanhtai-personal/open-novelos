import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useAnimatedRevealState } from "@/shared/presentation/hooks/useAnimatedRevealState";

const REVEAL_DURATION_MS = 220;

export function AnimatedReveal({
  show,
  children,
  className = "",
  visibleClassName = "",
  hiddenClassName = "",
}: {
  show: boolean;
  children: ReactNode;
  className?: string;
  visibleClassName?: string;
  hiddenClassName?: string;
}) {
  const { mounted, visible } = useAnimatedRevealState(show, REVEAL_DURATION_MS);
  // Once the reveal settles, drop overflow/transform: both create a scroll
  // container / containing block that silently breaks position:sticky
  // descendants (list search bars). Clipping is only needed mid-animation.
  const [settled, setSettled] = useState(show);
  useEffect(() => {
    if (!visible) {
      setSettled(false);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), REVEAL_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [visible]);
  const clipped = !visible || !settled;

  if (!mounted) return null;

  return (
    <div
      aria-hidden={!visible}
      className={`grid transition-[grid-template-rows,opacity,transform,margin] duration-[220ms] ease-out ${clipped ? "overflow-hidden" : "overflow-visible"} ${visible ? `grid-rows-[1fr] opacity-100 ${clipped ? "translate-y-0" : ""} ${visibleClassName}` : `pointer-events-none grid-rows-[0fr] -translate-y-1 opacity-0 ${hiddenClassName}`} ${className}`}
    >
      <div className={`min-h-0 ${clipped ? "overflow-hidden" : "overflow-visible"}`}>{children}</div>
    </div>
  );
}
