import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ActionButtonVariant = "primary" | "ai" | "success" | "secondary" | "warning" | "danger" | "ghost";
type ActionButtonSize = "sm" | "md";

const VARIANT_CLASSES: Record<ActionButtonVariant, string> = {
  primary:
    "border-primary/70 bg-primary text-primary-foreground shadow-[0_8px_22px_-10px_var(--primary)] hover:bg-primary/90",
  ai: "border-indigo-ink/40 bg-indigo-ink/12 text-indigo-200 hover:border-indigo-ink/60 hover:bg-indigo-ink/20",
  success: "border-success/40 bg-success text-success-foreground hover:bg-success/90",
  secondary:
    "border-border bg-secondary text-secondary-foreground hover:border-primary/40 hover:bg-accent",
  warning: "border-amber-ink/35 bg-amber-ink/10 text-amber-ink hover:bg-amber-ink/16",
  danger: "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/16",
  ghost: "border-transparent bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
};

export function ActionButton({
  variant = "secondary",
  size = "md",
  loading = false,
  icon,
  children,
  className = "",
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-w-0 items-center justify-center gap-2 rounded-lg border font-semibold transition-[background-color,border-color,color,opacity,transform,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40 ${size === "sm" ? "h-9 px-3 text-xs" : "min-h-10 px-4 py-2 text-sm"} ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : icon}
      <span className="truncate">{children}</span>
    </button>
  );
}
