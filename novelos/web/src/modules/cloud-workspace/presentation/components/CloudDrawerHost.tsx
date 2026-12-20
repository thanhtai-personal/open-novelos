import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { useCloudDrawerPortalTarget, useCloudDrawerState, type CloudDrawerRender } from "@/modules/cloud-workspace/presentation/hooks/useCloudDrawerState";

type CloudDrawerApi = {
  openDrawer: () => void;
  closeDrawer: () => void;
  loadDrawerContent: (render: CloudDrawerRender) => void;
};

const CloudDrawerContext = createContext<CloudDrawerApi | null>(null);

export function CloudDrawerProvider({ children }: { children: ReactNode }) {
  const { open, renderContent, openDrawer, closeDrawer, loadDrawerContent } = useCloudDrawerState();

  return (
    <CloudDrawerContext.Provider value={{ openDrawer, closeDrawer, loadDrawerContent }}>
      {children}
      <CloudDrawerHost open={open} renderContent={renderContent} closeDrawer={closeDrawer} />
    </CloudDrawerContext.Provider>
  );
}

export function useCloudDrawer() {
  const value = useContext(CloudDrawerContext);
  if (!value) throw new Error("useCloudDrawer must be used inside CloudDrawerProvider");
  return value;
}

function CloudDrawerHost({ open, renderContent, closeDrawer }: {
  open: boolean;
  renderContent: CloudDrawerRender | null;
  closeDrawer: () => void;
}) {
  const portalTarget = useCloudDrawerPortalTarget();
  const presence = useOverlayPresence(open);
  if (!presence.mounted || !portalTarget || !renderContent) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[100]" aria-hidden={!presence.visible}>
      {renderContent(presence.visible, closeDrawer)}
    </div>,
    portalTarget,
  );
}
