import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { AuthPanel } from "@/modules/auth/presentation/components/AuthPanel";
import type { HomeAuthController } from "@/modules/auth/presentation/hooks/useHomeAuth";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AuthModal({ auth }: { auth: HomeAuthController }) {
  const { t } = useUiLanguage();
  const presence = useOverlayPresence(auth.signInOpen, 220);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!presence.mounted) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [presence.mounted]);

  useEffect(() => {
    if (!presence.visible) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") auth.actions.closeSignIn();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [auth.actions, presence.visible]);

  if (!presence.mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[100] grid place-items-center p-4 transition-opacity duration-200 motion-reduce:transition-none ${
        presence.visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
      aria-hidden={!presence.visible}
    >
      <button
        type="button"
        className="studio-scrim absolute inset-0"
        aria-label={t("Đóng đăng nhập", "Close sign in")}
        onClick={auth.actions.closeSignIn}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Đăng nhập NovelOS", "Sign in to NovelOS")}
        className={`relative max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] overflow-y-auto transition duration-200 motion-reduce:transition-none ${
          presence.visible ? "translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-[0.98] opacity-0"
        }`}
      >
        <button
          ref={closeButtonRef}
          type="button"
          aria-label={t("Đóng đăng nhập", "Close sign in")}
          onClick={auth.actions.closeSignIn}
          className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-black/25 text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
        >
          <X className="h-4 w-4" />
        </button>
        <AuthPanel auth={auth} />
      </div>
    </div>,
    document.body,
  );
}
