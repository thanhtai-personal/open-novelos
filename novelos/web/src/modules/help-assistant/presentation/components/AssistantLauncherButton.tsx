import type { PointerEventHandler, RefObject, MouseEventHandler } from "react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { CultivationSpiritMark } from "@/shared/presentation/CultivationSpiritMark";

export function AssistantLauncherButton({
  buttonRef,
  floatingPosition,
  dragging,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  floatingPosition: { left: number; top: number } | null;
  dragging: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
  onPointerDown: PointerEventHandler<HTMLButtonElement>;
  onPointerMove: PointerEventHandler<HTMLButtonElement>;
  onPointerUp: PointerEventHandler<HTMLButtonElement>;
}) {
  const { translate } = useUiLanguage();
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={translate("assistant.launcherAria")}
      aria-haspopup="dialog"
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={
        floatingPosition
          ? {
              left: floatingPosition.left,
              top: floatingPosition.top,
              right: "auto",
              bottom: "auto",
            }
          : undefined
      }
      data-dragging={dragging ? "true" : undefined}
      className={`novelos-support-launcher fixed z-[60] ${floatingPosition ? "" : "bottom-[calc(env(safe-area-inset-bottom)+6rem)] right-4 sm:bottom-5 sm:right-5"} flex min-h-11 min-w-11 h-14 w-14 touch-none select-none flex-col items-center justify-center gap-0 rounded-full border-0 bg-transparent p-0 shadow-none backdrop-blur-none transition-transform duration-200 sm:w-24 ${dragging ? "cursor-grabbing" : "cursor-grab hover:-translate-y-1"} focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-ink/60`}
    >
      <CultivationSpiritMark size={64} />
      <span className="novelos-support-launcher__label" aria-hidden="true">
        {translate("assistant.launcherLabel")}
      </span>
    </button>
  );
}
