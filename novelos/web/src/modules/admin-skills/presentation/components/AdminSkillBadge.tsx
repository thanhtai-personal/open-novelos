import type { ReactNode } from "react";
import type { AdminSkill, PromotionStatus } from "@/modules/admin-skills/domain/admin-skill.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type BadgeTone = "neutral" | "jade" | "blue" | "violet" | "amber" | "green" | "red";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-border bg-secondary/35 text-muted-foreground",
  jade: "border-jade/30 bg-jade/10 text-jade",
  blue: "border-info/30 bg-info/10 text-info",
  violet: "border-indigo-ink/30 bg-indigo-ink/10 text-indigo-ink",
  amber: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  green: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  red: "border-red-400/30 bg-red-400/10 text-red-200",
};

export function AdminSkillBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: BadgeTone }) {
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[.08em] ${TONE_CLASSES[tone]}`}>{children}</span>;
}

export function PromotionStatusBadge({ status }: { status: PromotionStatus }) {
  const { t } = useUiLanguage();
  const labels: Record<PromotionStatus, readonly [string, string]> = {
    NOT_REQUESTED: ["Chưa đề nghị", "Not requested"],
    CANDIDATE: ["Ứng viên", "Candidate"],
    APPROVED_FOR_SYSTEM: ["Đã duyệt cho hệ thống", "Approved for system"],
    REJECTED: ["Đã từ chối", "Rejected"],
  };
  return <AdminSkillBadge tone={promotionTone(status)}>{t(labels[status][0], labels[status][1])}</AdminSkillBadge>;
}
export function SkillLifecycleBadge({ status }: { status: AdminSkill["status"] }) {
  const { t } = useUiLanguage();
  const labels: Record<AdminSkill["status"], readonly [string, string]> = {
    ACTIVE: ["Đang dùng", "Active"],
    DRAFT: ["Bản nháp", "Draft"],
    DEPRECATED: ["Ngừng khuyến nghị", "Deprecated"],
    ARCHIVED: ["Đã lưu trữ", "Archived"],
  };
  return <AdminSkillBadge tone={lifecycleTone(status)}>{t(labels[status][0], labels[status][1])}</AdminSkillBadge>;
}
export function ProjectScopeBadge() { const { t } = useUiLanguage(); return <AdminSkillBadge tone="jade">{t("Dự án", "Project")}</AdminSkillBadge>; }
export function GlobalScopeBadge() { const { t } = useUiLanguage(); return <AdminSkillBadge tone="violet">{t("Toàn hệ thống", "Global")}</AdminSkillBadge>; }

function promotionTone(status: PromotionStatus): BadgeTone { if (status === "APPROVED_FOR_SYSTEM") return "green"; if (status === "CANDIDATE") return "amber"; if (status === "REJECTED") return "red"; return "neutral"; }
function lifecycleTone(status: AdminSkill["status"]): BadgeTone { if (status === "ACTIVE") return "blue"; if (status === "DRAFT") return "amber"; if (status === "DEPRECATED") return "neutral"; return "red"; }
