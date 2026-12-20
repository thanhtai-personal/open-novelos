import { AlertTriangle, CircleHelp, Info, X } from "lucide-react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useInstructionViewState } from "@/shared/presentation/hooks/useInstructionViewState";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type InstructionTone = "help" | "info" | "warning";

const TONE_META = {
  help: {
    Icon: CircleHelp,
    button: "border-jade/20 bg-jade/7 text-jade hover:bg-jade/12 hover:border-jade/35",
    tooltip: "border-jade/15 bg-popover text-foreground",
    eyebrow: "text-jade/60",
  },
  info: {
    Icon: Info,
    button: "border-indigo-ink/20 bg-indigo-ink/7 text-indigo-ink hover:bg-indigo-ink/12 hover:border-indigo-ink/35",
    tooltip: "border-indigo-ink/15 bg-popover text-foreground",
    eyebrow: "text-indigo-ink/60",
  },
  warning: {
    Icon: AlertTriangle,
    button: "border-amber-ink/25 bg-amber-ink/8 text-amber-ink hover:bg-amber-ink/14 hover:border-amber-ink/40",
    tooltip: "border-amber-ink/20 bg-popover text-foreground",
    eyebrow: "text-amber-ink/70",
  },
} satisfies Record<InstructionTone, { Icon: typeof CircleHelp; button: string; tooltip: string; eyebrow: string }>;

const TOOLTIP_WIDTH = 288;
const TOOLTIP_Z_INDEX = 49;

export function InstructionView({
  title,
  children,
  tooltip,
  tone = "help",
  label,
  className = "",
}: {
  title: string;
  children: ReactNode;
  tooltip?: string;
  tone?: InstructionTone;
  label?: string;
  className?: string;
}) {
  const { t } = useUiLanguage();
  const tooltipText = tooltip ?? title;
  const state = useInstructionViewState(tooltipText);
  const meta = TONE_META[tone];
  const Icon = meta.Icon;

  return (
    <>
      <span className={`group relative inline-flex shrink-0 ${className}`}>
        <button
          ref={state.triggerRef}
          type="button"
          aria-describedby={state.tooltipId}
          aria-expanded={state.open}
          aria-label={title}
          onBlur={() => state.setTooltipOpen(false)}
          onClick={() => state.setOpen(true)}
          onFocus={() => { state.setTooltipOpen(true); state.positionTooltip(); }}
          onMouseEnter={() => { state.setTooltipOpen(true); state.positionTooltip(); }}
          onMouseLeave={() => state.setTooltipOpen(false)}
          className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-[background-color,border-color,color,opacity,transform] duration-200 ease-out hover:-translate-y-px focus:outline-none focus:ring-2 focus:ring-jade/25 ${label ? "min-w-0" : "w-8"} ${meta.button}`}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" />
          {label && <span className="truncate">{label}</span>}
        </button>
      </span>

      {typeof document !== "undefined" && createPortal(
        <span
          ref={state.tooltipRef}
          id={state.tooltipId}
          role="tooltip"
          aria-hidden={!state.tooltipOpen}
          style={{ left: state.tooltipPosition.left, top: state.tooltipPosition.top, width: TOOLTIP_WIDTH, zIndex: TOOLTIP_Z_INDEX }}
          className={`pointer-events-none fixed rounded-lg border bg-panel px-3 py-2 text-left text-xs leading-5 transition-[opacity,transform] duration-150 ease-out ${state.tooltipOpen ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"} ${meta.tooltip}`}
        >
          {tooltipText}
        </span>,
        document.body,
      )}

      {state.presence.mounted && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[85]" aria-hidden={!state.presence.visible}>
          <button type="button" aria-label={t("Đóng hướng dẫn", "Close instructions")} onClick={() => state.setOpen(false)} data-visible={state.presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/60" />
          <aside role="dialog" aria-modal="true" aria-labelledby={`${state.tooltipId}-drawer-title`} data-visible={state.presence.visible} className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex w-[min(92vw,28rem)] flex-col border-l border-jade/15">
            <header className="flex items-start justify-between gap-4 border-b border-sidebar-border px-5 py-4">
              <div className="min-w-0">
                <div className={`text-[10px] uppercase tracking-[.2em] ${meta.eyebrow}`}>{t("Hướng dẫn", "Instructions")}</div>
                <h2 id={`${state.tooltipId}-drawer-title`} className="mt-1 text-base font-semibold text-foreground">{title}</h2>
              </div>
              <button type="button" aria-label={t("Đóng hướng dẫn", "Close instructions")} onClick={() => state.setOpen(false)} className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-sidebar-border text-muted-foreground transition-[background-color,border-color,color] duration-200 hover:bg-sidebar-accent hover:text-sidebar-foreground">
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm leading-6 text-foreground/80">
              {children}
            </div>
          </aside>
        </div>,
        document.body,
      )}
    </>
  );
}
