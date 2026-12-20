import type { ReactNode } from "react";

export function AccountBoundaryCard({
  icon,
  eyebrow,
  title,
  description,
  tone,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  tone: "jade" | "indigo";
}) {
  return (
    <article className="account-boundary-card">
      <div
        className={
          tone === "jade"
            ? "account-boundary-card__icon text-jade"
            : "account-boundary-card__icon text-indigo-300"
        }
      >
        {icon}
      </div>
      <div className="font-mono text-[10px] uppercase tracking-[.14em] text-muted-foreground">
        {eyebrow}
      </div>
      <h3 className="mt-2 text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {description}
      </p>
    </article>
  );
}
