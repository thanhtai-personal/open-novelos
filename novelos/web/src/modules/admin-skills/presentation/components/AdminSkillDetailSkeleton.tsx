import { useUiLanguage } from "@/shared/i18n/ui-language";
import { LoadingView } from "@/shared/presentation/LoadingView";

export function AdminSkillDetailSkeleton() {
  const { t } = useUiLanguage();
  return <LoadingView size={112} className="min-h-[32rem] rounded-lg border border-border/70 bg-card/70 xl:min-h-[calc(100vh-8rem)] xl:sticky xl:top-24" message={t("Đang tải hồ sơ kỹ năng…", "Loading skill dossier…")} />;
}
