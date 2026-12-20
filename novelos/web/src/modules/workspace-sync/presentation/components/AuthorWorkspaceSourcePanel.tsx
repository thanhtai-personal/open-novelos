import { Cloud, HardDrive } from "lucide-react";
import type { WorkspaceSourcePreference } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSourcePreference";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AuthorWorkspaceSourcePanel({
  preference,
  onChange,
}: {
  preference: WorkspaceSourcePreference;
  onChange: (preference: WorkspaceSourcePreference) => void;
}) {
  const { t } = useUiLanguage();

  return (
    <section className="account-profile-panel">
      <div className="editorial-section-label">
        {t("Nguồn dữ liệu ưu tiên", "Preferred data source")}
      </div>
      <h2 className="mt-2 text-lg font-semibold text-foreground">
        {t("Nguồn chính của dự án", "Project primary source")}
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
        {t(
          "Chọn nguồn được ưu tiên khi cả Local và Cloud cùng khả dụng. Nếu nguồn đã chọn không dùng được, NovelOS tự chuyển sang nguồn còn lại. Sync vẫn đối chiếu cả hai phía và không phụ thuộc lựa chọn này.",
          "Choose the preferred source when both Local and Cloud are available. If the selected source is unavailable, NovelOS automatically falls back to the other side. Sync still compares both sides and is independent from this preference.",
        )}
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <SourceChoice
          checked={preference === "local"}
          icon={<HardDrive className="h-4 w-4" />}
          title={t("Ưu tiên bản cục bộ", "Prefer Local")}
          description={t(
            "Khi cả hai có dữ liệu, hiển thị và chỉnh sửa từ Local. Nếu Local không khả dụng thì tự dùng Cloud.",
            "When both sides are available, display and edit Local data. Fall back to Cloud when Local is unavailable.",
          )}
          onSelect={() => onChange("local")}
        />
        <SourceChoice
          checked={preference === "cloud"}
          icon={<Cloud className="h-4 w-4" />}
          title={t("Ưu tiên bản đám mây", "Prefer Cloud")}
          description={t(
            "Khi cả hai có dữ liệu, hiển thị và chỉnh sửa snapshot Cloud. Nếu Cloud không khả dụng thì tự dùng Local.",
            "When both sides are available, display and edit the Cloud snapshot. Fall back to Local when Cloud is unavailable.",
          )}
          onSelect={() => onChange("cloud")}
        />
      </div>
    </section>
  );
}

function SourceChoice({
  checked,
  description,
  icon,
  onSelect,
  title,
}: {
  checked: boolean;
  description: string;
  icon: React.ReactNode;
  onSelect: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onSelect}
      className={`grid gap-2 rounded-md border p-4 text-left transition-colors ${
        checked
          ? "border-jade/40 bg-jade/10"
          : "border-border bg-background/20 hover:border-jade/25 hover:bg-card/70"
      }`}
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <span className={checked ? "text-jade" : "text-muted-foreground"}>{icon}</span>
        {title}
      </span>
      <span className="text-xs leading-5 text-muted-foreground">{description}</span>
    </button>
  );
}
