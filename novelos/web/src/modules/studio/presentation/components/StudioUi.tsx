import type { ReactNode } from "react";
import { FileSearch, FileText, Loader2 } from "lucide-react";
import type { FilePreview, ProjectFileEntry } from "@/modules/studio/domain/studio.types";
import { humanBytes } from "@/modules/studio/presentation/utils/studio-formatters";
import { FileViewer } from "@/modules/studio/presentation/components/file-viewers/FileViewer";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function StatusPill({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap transition-[background-color,border-color,color] duration-200 ${ok ? "border-success/30 bg-success/10 text-success" : "border-amber-ink/30 bg-amber-ink/10 text-amber-ink"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-success" : "bg-amber-ink"}`} />
      {children}
    </span>
  );
}

export function Panel({
  title,
  subtitle,
  icon,
  actions,
  className = "",
  children,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`xianxia-panel studio-panel p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <header className="studio-panel__header mb-4 flex min-h-9 flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="min-w-0 truncate text-[15px] font-semibold leading-8 tracking-[-0.01em] text-foreground">
                  {title}
                </h2>
              )}
              {subtitle && <div className="mt-0.5 text-sm leading-5 text-muted-foreground">{subtitle}</div>}
            </div>
          </div>
          {actions && <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Metric({ icon, label, value, sub }: { icon?: ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="editorial-stat snap-start px-1 sm:px-3">
      <div className="editorial-stat-label flex min-w-0 items-center gap-2">
        {icon ? <span className="shrink-0 text-jade/80">{icon}</span> : null}
        <span className="truncate">{label}</span>
      </div>
      <div className="editorial-stat-value">{value}</div>
      {sub ? <div className="mt-1 text-xs leading-5 text-muted-foreground/75">{sub}</div> : null}
    </div>
  );
}

export function FlowRow({ label, text }: { label: string; text: string }) {
  return (
    <div className="border-b border-border py-4 last:border-0">
      <div className="text-sm font-medium text-foreground">{label}</div>
      <div className="mt-1 text-xs leading-5 text-muted-foreground">{text}</div>
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="studio-empty-state rounded-xl border border-dashed border-border bg-secondary/40 px-5 py-6">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-ink ring-4 ring-indigo-ink/20" />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-foreground">{title}</div>
          <p className="mt-1.5 max-w-2xl text-xs leading-5 text-muted-foreground">{text}</p>
          {action && <div className="mt-4">{action}</div>}
        </div>
      </div>
    </div>
  );
}

export function Diagnostic({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 snap-start border-t border-border py-3">
      <div className="font-mono text-[11px] uppercase tracking-[.12em] text-muted-foreground">{label}</div>
      <div className="mt-1.5 break-all text-xs leading-5 text-foreground/85">{value}</div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="studio-field grid gap-1.5">
      <span className="text-xs font-medium text-foreground/90">{label}</span>
      {children}
      {hint && <span className="text-[11px] leading-4 text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, title, text, compact = false }: { checked: boolean; onChange: (checked: boolean) => void; title: string; text: string; compact?: boolean }) {
  return (
    <label className={`flex cursor-pointer items-start justify-between gap-4 border-b border-border px-1 transition-colors last:border-0 hover:bg-accent/40 ${compact ? "py-3" : "py-4"}`}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{text}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="studio-switch mt-0.5 shrink-0" />
    </label>
  );
}

export function FilePreviewBlock({ preview }: { preview: FilePreview }) {
  return <FileViewer preview={preview} />;
}

export function ArtifactList({ files, active, onOpen }: { files: ProjectFileEntry[]; active: string | null; onOpen: (file: ProjectFileEntry) => void }) {
  const { language, t } = useUiLanguage();
  if (!files.length) return <p className="text-sm text-muted-foreground">{t("Không có dữ liệu.", "No data.")}</p>;
  return (
    <div className="grid max-h-[72vh] gap-1 overflow-auto">
      {files.map((row) => (
        <button key={row.path} onClick={() => onOpen(row)} className={`w-full rounded-lg border px-3 py-2.5 text-left text-sm transition-[background-color,color,border-color] duration-200 ${active === row.path ? "border-primary/35 bg-primary/10 text-foreground" : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"}`}>
          <div className="truncate font-medium">{row.name}</div>
          <div className="mt-1 flex justify-between gap-2 text-[11px] text-muted-foreground/80">
            <span className="truncate">{row.path}</span>
            <span className="shrink-0">{humanBytes(row.size, language)}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

export function ArtifactBrowser({ title, files, preview, busy, empty, onOpen }: { title: string; files: ProjectFileEntry[]; preview: FilePreview | null; busy: boolean; empty: string; onOpen: (file: ProjectFileEntry) => void }) {
  const { t } = useUiLanguage();
  return (
    <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <Panel title={title} icon={<FileText className="h-4 w-4" />}>
        {files.length ? <ArtifactList files={files} active={preview?.path ?? null} onOpen={onOpen} /> : <EmptyState title={t("Chưa có dữ liệu", "No data yet")} text={empty} />}
      </Panel>
      <Panel title={preview?.path ?? t("Chọn tệp để xem", "Select a file to view")} icon={busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />}>
        {preview ? <FilePreviewBlock preview={preview} /> : <p className="text-sm text-muted-foreground">{t("NovelOS đọc tệp trực tiếp từ hệ thống tệp của dự án.", "NovelOS reads files directly from the project filesystem.")}</p>}
      </Panel>
    </div>
  );
}
