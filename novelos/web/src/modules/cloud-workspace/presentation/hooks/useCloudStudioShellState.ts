import { useEffect, useState } from "react";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";

export function useCloudStudioShellState(
  onSelectTab: (tab: StudioTab) => void,
) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const mobilePresence = useOverlayPresence(mobileOpen);
  const syncPresence = useOverlayPresence(syncOpen);

  useEffect(() => {
    if (!mobileOpen && !syncOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (syncOpen) setSyncOpen(false);
      else setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen, syncOpen]);

  return {
    collapsed,
    mobileOpen,
    syncOpen,
    mobilePresence,
    syncPresence,
    toggleCollapsed: () => setCollapsed((value) => !value),
    openMobile: () => setMobileOpen(true),
    closeMobile: () => setMobileOpen(false),
    openSync: () => setSyncOpen(true),
    closeSync: () => setSyncOpen(false),
    selectTab: (tab: StudioTab) => {
      onSelectTab(tab);
      setMobileOpen(false);
    },
  };
}
