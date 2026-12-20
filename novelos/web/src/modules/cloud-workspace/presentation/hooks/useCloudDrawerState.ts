import { useCallback, useEffect, useState, type ReactNode } from "react";

export type CloudDrawerRender = (open: boolean, closeDrawer: () => void) => ReactNode;

export function useCloudDrawerState() {
  const [open, setOpen] = useState(false);
  const [renderContent, setRenderContent] = useState<CloudDrawerRender | null>(null);
  const openDrawer = useCallback(() => setOpen(true), []);
  const closeDrawer = useCallback(() => setOpen(false), []);
  const loadDrawerContent = useCallback((render: CloudDrawerRender) => setRenderContent(() => render), []);
  return { open, renderContent, openDrawer, closeDrawer, loadDrawerContent };
}

export function useCloudDrawerPortalTarget() {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setPortalTarget(document.body), []);
  return portalTarget;
}
