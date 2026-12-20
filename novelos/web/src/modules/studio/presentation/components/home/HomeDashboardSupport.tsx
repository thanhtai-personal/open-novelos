import { BookOpenText, GitBranch, Home, PenLine } from "lucide-react";
import type { ReactNode } from "react";
import { projectDestinationHref } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

type Tone = "jade" | "amber" | "indigo";

function toneClass(tone: Tone) {
  return tone === "jade" ? "text-jade" : tone === "amber" ? "text-primary" : "text-info";
}

export function HomeMetric({ label, value, tone }: { label: string; value: string; tone: Tone }) {
  return (
    <div className="rounded border border-border bg-background px-3 py-2.5">
      <div className="font-mono text-[8px] uppercase tracking-[.12em] text-muted-foreground">{label}</div>
      <div className={`mt-2 font-mono text-lg font-semibold ${toneClass(tone)}`}>{value}</div>
    </div>
  );
}

export function HomeDeskCard({
  href,
  icon,
  eyebrow,
  title,
  description,
  footer,
  tone,
}: {
  href: string;
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  footer: string;
  tone: Tone;
}) {
  const color = toneClass(tone);
  return (
    <AppLink href={href} className="home-desk-card group flex min-h-40 flex-col rounded-lg border border-border bg-card p-4 hover:border-jade/45">
      <div className={`flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.12em] ${color}`}>
        {icon}
        {eyebrow}
      </div>
      <h3 className="xianxia-literary mt-3 text-lg font-medium text-foreground group-hover:text-primary">{title}</h3>
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{description}</p>
      <div className="mt-auto border-t border-border pt-3 font-mono text-[10px] uppercase tracking-[.1em] text-muted-foreground">{footer}</div>
    </AppLink>
  );
}

export function HomeMobileWorkflow({ projectId }: { projectId: string }) {
  const { t } = useUiLanguage();
  const items = [
    { href: projectDestinationHref(projectId, "overview"), label: t("Tổng quan", "Overview"), Icon: Home },
    { href: projectDestinationHref(projectId, "plan", "outline"), label: t("Kế hoạch", "Plan"), Icon: GitBranch },
    { href: projectDestinationHref(projectId, "write"), label: t("Viết", "Write"), Icon: PenLine },
    { href: projectDestinationHref(projectId, "bible", "canon"), label: t("Ngữ cảnh", "Context"), Icon: BookOpenText },
  ];

  return (
    <nav
      className="xianxia-project-statusbar !fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t px-1 pb-[env(safe-area-inset-bottom,0px)] md:hidden"
      aria-label={t("Quy trình sáng tác", "Writing workflow")}
    >
      {items.map(({ href, label, Icon }, index) => (
        <AppLink
          key={href}
          href={href}
          className={`flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[10px] ${index === 0 ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Icon className="h-4 w-4" />
          <span className="max-w-full truncate">{label}</span>
        </AppLink>
      ))}
    </nav>
  );
}
