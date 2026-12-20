import { useEffect, useId, useRef, useState } from "react";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";

export function useMobileWorkspaceNavigation() {
  const [open, setOpen] = useState(false);
  const presence = useOverlayPresence(open, 220);
  const titleId = useId();
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  function closeMenu() {
    setOpen(false);
    window.requestAnimationFrame(() => moreButtonRef.current?.focus());
  }

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") closeMenu(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return {
    open,
    openMenu: () => setOpen(true),
    closeMenu,
    titleId,
    moreButtonRef,
    closeButtonRef,
    ...presence,
  };
}
