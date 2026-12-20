import { useEffect, useId, useState } from "react";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";

export function useNavigationDisclosure(active: boolean, defaultOpen: boolean) {
  const [open, setOpen] = useState(defaultOpen || active);
  const contentId = useId();
  const presence = useOverlayPresence(open, 220);

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  return { open, toggle: () => setOpen((value) => !value), contentId, presence };
}
