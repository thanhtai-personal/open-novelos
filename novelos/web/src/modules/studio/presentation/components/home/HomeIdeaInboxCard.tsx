import { Lightbulb } from "lucide-react";
import { HomeDeskCard } from "@/modules/studio/presentation/components/home/HomeDashboardSupport";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function HomeIdeaInboxCard({ href }: { href: string }) {
  const { t } = useUiLanguage();
  return (
    <HomeDeskCard
      href={href}
      icon={<Lightbulb className="h-5 w-5" />}
      eyebrow={t("Hòm ý tưởng", "Idea inbox")}
      title={t("Tia sáng chưa vào Dàn ý", "Ideas not yet in the outline")}
      description={t(
        "Ghi chép và phát triển mầm truyện ngoài project mà không làm loãng Canon.",
        "Capture story sparks outside the project without weakening Canon.",
      )}
      footer={t("Chưa khóa Canon", "Not Canon-locked")}
      tone="amber"
    />
  );
}
