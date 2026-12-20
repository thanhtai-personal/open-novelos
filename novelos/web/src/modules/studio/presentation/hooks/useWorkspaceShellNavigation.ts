import { useCallback, useEffect, useState } from "react";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";

export function useWorkspaceShellNavigation() {
  const [open, setOpen] = useState(false);
  const presence = useOverlayPresence(open, 220);
  const show = useCallback(() => setOpen(true), []);
  const hide = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hide, open]);

  return { hide, open, presence, show };
}
