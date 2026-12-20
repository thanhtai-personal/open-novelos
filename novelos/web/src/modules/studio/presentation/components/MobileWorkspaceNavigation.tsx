import { MoreHorizontal, X, type LucideIcon } from "lucide-react";
import { AppLink } from "@/shared/presentation/AppLink";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useMobileWorkspaceNavigation } from "@/modules/studio/presentation/hooks/useMobileWorkspaceNavigation";

export type MobileNavigationItem = {
  key: string;
  href: string;
  label: string;
  Icon: LucideIcon;
  active: boolean;
  group?: "admin" | "more";
};

export function MobileWorkspaceNavigation({ primaryItems, moreItems, moreLabel, adminLabel, moreSectionLabel, closeLabel }: { primaryItems: MobileNavigationItem[]; moreItems: MobileNavigationItem[]; moreLabel: string; adminLabel: string; moreSectionLabel: string; closeLabel: string; }) {
  const { t } = useUiLanguage();
  const menu = useMobileWorkspaceNavigation();
  const { open, mounted, visible, titleId, moreButtonRef, closeButtonRef, closeMenu } = menu;

  const adminItems = moreItems.filter((item) => item.group === "admin");
  const secondaryItems = moreItems.filter((item) => item.group !== "admin");
  const moreActive = moreItems.some((item) => item.active);

  return (
    <>
      <nav className="xianxia-project-statusbar !fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom,0px)] md:hidden" aria-label={t("Điều hướng không gian làm việc", "Workspace navigation")}>
        <div className="grid grid-cols-5 items-stretch px-1 pt-1">
          {primaryItems.slice(0, 4).map((item) => <MobileNavLink key={item.key} item={item} />)}
          <button
            ref={moreButtonRef}
            type="button"
            aria-expanded={open}
            aria-controls={titleId}
            onClick={menu.openMenu}
            className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-md border-t-2 px-1.5 py-1.5 text-[11px] leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${moreActive ? "border-primary bg-primary/10 font-medium text-primary" : "border-transparent text-muted-foreground active:bg-accent"}`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>{moreLabel}</span>
          </button>
        </div>
      </nav>

      {mounted ? (
        <div className="fixed inset-0 z-[70] md:hidden" role="presentation">
          <button
            type="button"
            aria-label={closeLabel}
            className={`studio-scrim absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none ${visible ? "opacity-100" : "opacity-0"}`}
            onClick={closeMenu}
          />
          <section
            id={titleId}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${titleId}-heading`}
            className={`absolute inset-x-0 bottom-0 max-h-[82vh] overflow-y-auto studio-dialog-surface rounded-t-2xl border-t px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-4 shadow-2xl transition-transform duration-200 motion-reduce:transition-none ${visible ? "translate-y-0" : "translate-y-full"}`}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id={`${titleId}-heading`} className="text-lg font-semibold text-foreground">{moreLabel}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{moreSectionLabel}</p>
              </div>
              <button ref={closeButtonRef} type="button" onClick={closeMenu} aria-label={closeLabel} className="grid h-10 w-10 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X className="h-4 w-4" /></button>
            </div>

            {adminItems.length ? (
              <div className="mb-5">
                <div className="mb-2 text-xs font-semibold uppercase tracking-[.08em] text-primary">{adminLabel}</div>
                <div className="grid grid-cols-2 gap-2">{adminItems.map((item) => <SheetNavLink key={item.key} item={item} onSelect={closeMenu} />)}</div>
              </div>
            ) : null}
            {secondaryItems.length ? (
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">{moreSectionLabel}</div>
                <div className="grid grid-cols-2 gap-2">{secondaryItems.map((item) => <SheetNavLink key={item.key} item={item} onSelect={closeMenu} />)}</div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </>
  );
}

function MobileNavLink({ item }: { item: MobileNavigationItem }) {
  const { href, active, label, Icon } = item;
  return <AppLink href={href} aria-current={active ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-md border-t-2 px-1.5 py-1.5 text-[11px] leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? "border-primary bg-primary/10 font-medium text-primary" : "border-transparent text-muted-foreground active:bg-accent"}`}><Icon className="h-5 w-5" /><span className="max-w-full truncate text-center">{label}</span></AppLink>;
}

function SheetNavLink({ item, onSelect }: { item: MobileNavigationItem; onSelect: () => void }) {
  const { href, active, label, Icon } = item;
  return <AppLink href={href} onClick={onSelect} aria-current={active ? "page" : undefined} className={`flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? "border-primary/40 bg-primary/10 font-medium text-primary" : "border-border bg-card/70 text-muted-foreground"}`}><Icon className="h-4 w-4 shrink-0" /><span className="min-w-0">{label}</span></AppLink>;
}
