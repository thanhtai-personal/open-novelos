import type { ReactNode } from "react";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";

type NoticeTone = "neutral" | "success" | "warning" | "error";

const TONE_CLASS: Record<NoticeTone, string> = {
  neutral: "border-border bg-secondary/70 text-foreground/85",
  success: "border-success/40 bg-success/10 text-success",
  warning: "border-amber-ink/40 bg-amber-ink/10 text-amber-ink",
  error: "border-destructive/50 bg-destructive/10 text-destructive",
};

export function InlineNotice({
  show,
  children,
  tone = "neutral",
  className = "",
  visibleClassName = "mt-3",
}: {
  show: boolean;
  children: ReactNode;
  tone?: NoticeTone;
  className?: string;
  visibleClassName?: string;
}) {
  return (
    <AnimatedReveal show={show} visibleClassName={visibleClassName}>
      <div role="status" aria-live="polite" className={`rounded-lg border px-3 py-2 text-xs leading-5 ${TONE_CLASS[tone]} ${className}`}>
        {children}
      </div>
    </AnimatedReveal>
  );
}
