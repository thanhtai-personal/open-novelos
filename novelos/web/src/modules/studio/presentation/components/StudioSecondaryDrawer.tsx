import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { useUiLanguage } from "@/shared/i18n/ui-language";

/**
 * Secondary-content drawer: the main screen shows the primary list/content
 * first; filters, metadata, explanations and record detail live here.
 * Mobile renders a bottom sheet, desktop a right-hand drawer.
 * Closes with the X button, the backdrop, or Escape.
 */
export function StudioSecondaryDrawer({
  open,
  title,
  subtitle,
  wide = false,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useUiLanguage();
  const presence = useOverlayPresence(open);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!presence.mounted || typeof document === "undefined") return null;

  const widthClass = wide ? "sm:w-[min(46rem,96vw)]" : "sm:w-[min(34rem,96vw)]";
  const motionClass = presence.visible
    ? "translate-y-0 sm:translate-x-0"
    : "translate-y-full sm:translate-y-0 sm:translate-x-full";

  return createPortal(
    <div className="fixed inset-0 z-[95]" aria-hidden={!presence.visible}>
      <button
        type="button"
        aria-label={`${t("Đóng", "Close")} ${title}`}
        onClick={onClose}
        data-visible={presence.visible}
        className="novelos-overlay-backdrop absolute inset-0 bg-black/60"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-visible={presence.visible}
        className={[
          "absolute inset-x-0 bottom-0 flex max-h-[90dvh] w-full max-w-[100vw] flex-col overflow-x-hidden rounded-t-2xl",
          "border-t border-border bg-card shadow-2xl transition-transform duration-300",
          "ease-[cubic-bezier(.2,.75,.2,1)] sm:inset-x-auto sm:inset-y-0 sm:right-0",
          "sm:h-dvh sm:max-h-none sm:rounded-none sm:border-l sm:border-t-0",
          widthClass,
          motionClass,
        ].join(" ")}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-foreground">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
          <button
            ref={closeButton}
            type="button"
            aria-label={`${t("Đóng", "Close")} ${title}`}
            onClick={onClose}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

/** Clearly labelled Vietnamese opener for secondary content, with an
 * active-filter badge so hidden state is never invisible. */
export function SecondaryDrawerButton({
  label,
  activeCount = 0,
  icon,
  onClick,
}: {
  label: string;
  activeCount?: number;
  icon?: ReactNode;
  onClick: () => void;
}) {
  const { t } = useUiLanguage();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent"
    >
      {icon ?? <SlidersHorizontal className="h-4 w-4" />}
      {label}
      {activeCount > 0 ? (
        <span className="rounded-full border border-jade/35 bg-jade/10 px-1.5 py-0.5 text-[11px] font-semibold text-jade">
          {t("đang lọc", "filtering")} {activeCount}
        </span>
      ) : null}
    </button>
  );
}
