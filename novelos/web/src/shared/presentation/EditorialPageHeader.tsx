import type { ReactNode } from "react";

export function EditorialPageHeader({
  eyebrow,
  title,
  description,
  actions,
  compact = false,
}: {
  eyebrow: string;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
}) {
  return (
    <header className={`editorial-page-header ${compact ? "editorial-page-header--compact" : ""}`}>
      <div className="min-w-0">
        <div className="editorial-kicker">{eyebrow}</div>
        {title != null ? <h1 className="editorial-page-title">{title}</h1> : null}
        {description ? <div className="editorial-page-copy">{description}</div> : null}
      </div>
      {actions ? <div className="editorial-page-actions">{actions}</div> : null}
    </header>
  );
}
