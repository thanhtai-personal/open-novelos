import { useEffect } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { useUiLanguage } from "@/shared/i18n/ui-language";

/**
 * Drawer for secondary information only. The main screen keeps the key
 * numbers and primary actions visible; long lists, explanations and
 * technical detail live behind a clearly labelled Vietnamese button.
 * Closes with Escape, the backdrop, or the close button. On mobile it
 * covers almost the full width (bottom-sheet-like reading column).
 */
export function SecondaryInfoDrawer({
  open,
  onClose,
  title,
  description,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useUiLanguage();
  const presence = useOverlayPresence(open);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
  if (!presence.mounted || typeof document === "undefined") return null;
  const widthClass = wide ? "w-[min(96vw,64rem)]" : "w-[min(96vw,44rem)]";
  return createPortal(
    <div className="fixed inset-0 z-[80]" aria-hidden={!presence.visible} inert={!presence.visible}>
      <button
        type="button"
        aria-label={t("Đóng panel phụ", "Close secondary panel")}
        onClick={onClose}
        data-visible={presence.visible}
        className="novelos-overlay-backdrop absolute inset-0 bg-black/60"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-visible={presence.visible}
        className={`novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex h-dvh max-w-[100vw] overflow-x-hidden ${widthClass} flex-col border-l border-jade/15`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-sidebar-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate font-semibold text-foreground">{title}</h2>
            {description ? (
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            autoFocus
            aria-label={t("Đóng", "Close")}
            onClick={onClose}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-5">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

/** Clearly labelled trigger so secondary content is never hidden silently. */
export function SecondaryInfoButton({
  label,
  onClick,
  badge,
}: {
  label: string;
  onClick: () => void;
  badge?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-medium text-foreground transition-colors hover:border-jade/40 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span>{label}</span>
      {badge ? (
        <span className="rounded-full border border-amber-ink/30 bg-amber-ink/10 px-2 py-0.5 text-[11px] font-semibold text-amber-ink">
          {badge}
        </span>
      ) : null}
    </button>
  );
}
