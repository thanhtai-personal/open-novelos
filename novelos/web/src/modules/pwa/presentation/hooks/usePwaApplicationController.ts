import { useCallback, useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isInstallPromptEvent(event: Event): event is InstallPromptEvent {
  return "prompt" in event && "userChoice" in event;
}

export function usePwaApplicationController() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [waitingRegistration, setWaitingRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const captureInstallPrompt = (event: Event) => {
      if (!isInstallPromptEvent(event)) return;
      event.preventDefault();
      setInstallPrompt(event);
    };

    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    let reloading = false;
    const reloadAfterActivation = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };
    const registrationPromise = navigator.serviceWorker.register("/novelos-sw.js");
    const inspectRegistration = (registration: ServiceWorkerRegistration) => {
      if (registration.waiting) setWaitingRegistration(registration);
    };
    const inspectInstallingWorker = (registration: ServiceWorkerRegistration) => {
      const worker = registration.installing;
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
          inspectRegistration(registration);
        }
      });
    };

    void registrationPromise.then((registration) => {
      inspectRegistration(registration);
      registration.addEventListener("updatefound", () => inspectInstallingWorker(registration));
      inspectInstallingWorker(registration);
    }).catch(() => {
      // PWA support is progressive. A registration failure must not block NovelOS.
    });
    navigator.serviceWorker.addEventListener("controllerchange", reloadAfterActivation);

    return () => navigator.serviceWorker.removeEventListener("controllerchange", reloadAfterActivation);
  }, []);

  const requestInstall = useCallback(async () => {
    if (!installPrompt) return;
    setInstalling(true);
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
      setInstalling(false);
    }
  }, [installPrompt]);

  const activateUpdate = useCallback(() => {
    waitingRegistration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  }, [waitingRegistration]);

  return {
    canInstall: installPrompt !== null,
    hasWaitingUpdate: waitingRegistration !== null,
    installing,
    dismissInstall: () => setInstallPrompt(null),
    requestInstall,
    activateUpdate,
  };
}
