import { Cloud, HardDrive } from "lucide-react";
import type { ReactNode } from "react";
import type { WorkspaceSourcePreference } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSourcePreference";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { primaryStorageProviders } from "@/modules/storage-providers/domain/storage-provider-definitions";

export function WorkspaceSourceSelector({
  source,
  localAvailable,
  cloudAvailable,
  onChange,
}: {
  source: WorkspaceSourcePreference;
  localAvailable: boolean;
  cloudAvailable: boolean;
  onChange: (source: WorkspaceSourcePreference) => void;
}) {
  const { t } = useUiLanguage();
  const availableProviders = primaryStorageProviders().filter((provider) =>
    provider.id === "local" ? localAvailable : cloudAvailable,
  );
  if (!availableProviders.length) return null;

  if (availableProviders.length === 1) {
    const provider = availableProviders[0];
    const local = provider.id === "local";
    return (
      <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs text-muted-foreground">
        {local ? <HardDrive className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{t(provider.label.vi, provider.label.en)}</span>
      </span>
    );
  }

  return (
    <div
      className="inline-flex h-9 shrink-0 items-center rounded-md border border-border bg-card p-0.5"
      role="group"
      aria-label={t("Nguồn dữ liệu dự án", "Project data source")}
    >
      {availableProviders.map((provider) => {
        const providerId = provider.id as WorkspaceSourcePreference;
        return (
          <SourceButton
            key={provider.id}
            active={source === providerId}
            label={t(provider.label.vi, provider.label.en)}
            icon={provider.id === "local" ? <HardDrive className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}
            onClick={() => onChange(providerId)}
          />
        );
      })}
    </div>
  );
}

function SourceButton({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        active
          ? "bg-secondary text-foreground"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
