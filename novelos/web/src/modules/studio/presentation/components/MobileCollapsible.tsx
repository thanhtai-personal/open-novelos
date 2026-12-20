import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useToggleState } from "@/shared/presentation/hooks/useToggleState";

export function MobileCollapsible({
  title,
  icon,
  children,
  defaultMobileOpen = false,
  collapsibleDesktop = false,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  defaultMobileOpen?: boolean;
  collapsibleDesktop?: boolean;
}) {
  const open = useToggleState(defaultMobileOpen);
  const buttonClass = collapsibleDesktop
    ? "flex w-full items-center justify-between gap-3 p-4 text-left"
    : "flex w-full items-center justify-between gap-3 p-4 text-left lg:hidden";
  const headingClass = collapsibleDesktop
    ? "hidden"
    : "hidden items-center gap-2 px-5 pt-5 text-sm font-semibold text-slate-200 lg:flex";

  return (
    <section className="overflow-hidden border-y border-border/70">
      <button
        type="button"
        aria-expanded={open.value}
        onClick={open.toggle}
        className={`${buttonClass} transition-colors duration-200 hover:bg-slate-800/35`}
      >
          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-200">
          <span className="shrink-0 text-emerald-300/90">{icon}</span>
          <span className="truncate">{title}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-300 ease-[cubic-bezier(.2,.75,.2,1)] ${open.value ? "rotate-180" : ""}`} />
      </button>

      <h2 className={headingClass}>
        <span className="text-emerald-300/90">{icon}</span>
        {title}
      </h2>

      <div
        aria-hidden={!open.value && collapsibleDesktop ? true : undefined}
        className={`${collapsibleDesktop ? "grid" : "grid lg:block"} transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(.2,.75,.2,1)] ${open.value ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 lg:opacity-100"}`}
      >
        <div className={`min-h-0 overflow-hidden ${!open.value && collapsibleDesktop ? "pointer-events-none" : ""}`}>
          <div className={collapsibleDesktop ? "px-4 pb-4 sm:px-5 sm:pb-5" : "px-4 pb-4 lg:px-5 lg:pb-5 lg:pt-4"}>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
