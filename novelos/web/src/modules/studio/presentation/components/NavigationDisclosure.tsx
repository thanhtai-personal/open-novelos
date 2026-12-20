import type { ReactNode } from "react";
import { StitchIcon } from "@/shared/presentation/StitchIcon";
import { useNavigationDisclosure } from "@/modules/studio/presentation/hooks/useNavigationDisclosure";

export function NavigationDisclosure({
  label,
  icon,
  active = false,
  defaultOpen = false,
  compact = false,
  children,
}: {
  label: string;
  icon: string;
  active?: boolean;
  defaultOpen?: boolean;
  compact?: boolean;
  children: ReactNode;
}) {
  const { open, toggle, contentId, presence } = useNavigationDisclosure(active, defaultOpen);

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={toggle}
        className={`flex w-full cursor-pointer items-center gap-2 rounded-md text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          compact ? "min-h-9 px-2 text-[13px]" : "min-h-10 px-2.5 text-sm font-medium"
        } ${active ? "text-primary" : "text-sidebar-foreground/85 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"}`}
      >
        <StitchIcon name={icon} className={compact ? "text-[18px]" : "text-[20px]"} />
        <span className="min-w-0 flex-1 break-words leading-snug">{label}</span>
        <StitchIcon
          name="chevron_right"
          className={`text-[18px] text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-90" : "rotate-0"}`}
        />
      </button>

      {presence.mounted ? (
        <div
          id={contentId}
          aria-hidden={!presence.visible}
          inert={!presence.visible}
          data-visible={presence.visible}
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
            presence.visible ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">{children}</div>
        </div>
      ) : null}
    </div>
  );
}
