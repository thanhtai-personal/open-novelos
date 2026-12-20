import {
  ArrowRight,
  BookOpenText,
  CloudCog,
  FileCheck2,
  GitBranch,
  PenLine,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { projectDestinationHref } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

export function ProjectOverviewTab({ studio }: { studio: StudioController }) {
  const data = studio.data!;
  const { t } = useUiLanguage();
  const projectId = data.project.id;
  const nextChapter = data.story.nextChapter;
  const nextTitle = data.story.nextChapterTitle || t("Chương kế tiếp", "Next chapter");
  const chapterProgress = data.story.maxPlannedChapter > 0
    ? Math.min(100, Math.round((data.story.lastCompletedChapter / data.story.maxPlannedChapter) * 100))
    : 0;
  const graphCount = data.storyGraph.counts.nodes;
  const reviewCount = data.rawChapters.length;
  const issueCount = data.structureHealth.counts.partial
    + data.structureHealth.counts.quarantined
    + data.storyGraph.counts.criticalIssues;
  const contextCount = data.storyGraph.counts.canonLikeNodes || data.source.sectionCount;
  const checkpoint = data.story.plan.continuityChecks[0] ?? data.story.plan.constraints[0] ?? "";
  const [detailOpen, setDetailOpen] = useState(false);
  const cloudSyncLabel = data.cloudSync.state === "SYNCED"
    ? t("Đã đồng bộ đám mây", "Cloud synced")
    : data.cloudSync.state === "UNLINKED"
      ? t("Chưa liên kết đám mây", "Cloud unlinked")
      : t("Bản cục bộ hiện hành", "Local current");

  return (
    <div className="project-overview-final flex min-w-0 flex-col">
      <section className="border-b border-border pb-4 pt-1">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="editorial-kicker">{t("Tổng quan tác phẩm", "Project overview")} · {data.project.name}</div>
            <h2 className="xianxia-literary mt-2 text-2xl font-medium leading-tight tracking-[-.02em] text-foreground sm:text-3xl">
              {data.project.name}
              <span className="ml-3 hidden align-middle font-mono text-[11px] font-normal uppercase tracking-[.08em] text-muted-foreground sm:inline">
                {cloudSyncLabel}
              </span>
            </h2>
            <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {data.project.description || t(
                `Đã chốt ${data.story.lastCompletedChapter} chương · ${data.source.fileCount} tệp nguồn · ${graphCount} nút trong đồ thị truyện.`,
                `${data.story.lastCompletedChapter} settled chapters · ${data.source.fileCount} source files · ${graphCount} story-graph nodes.`,
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-[.08em] text-muted-foreground">
              <span><b className="font-medium text-foreground">{data.story.lastCompletedChapter}</b> {t("chương đã chốt", "settled chapters")}</span>
              <span><b className="font-medium text-jade">{contextCount}</b> Canon</span>
              <span><b className="font-medium text-primary">{data.storyGraph.counts.criticalIssues}</b> {t("cảnh báo đồ thị", "graph alerts")}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <AppLink href={projectDestinationHref(projectId, "write")} className="xianxia-primary-action inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm font-semibold">
              <PenLine className="h-4 w-4" />{t(`Tiếp tục viết Chương ${nextChapter}`, `Continue Chapter ${nextChapter}`)}<ArrowRight className="h-4 w-4" />
            </AppLink>
            <AppLink href={projectDestinationHref(projectId, "plan", "outline")} className="xianxia-toolbar-control inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm">
              <GitBranch className="h-4 w-4" />{t("Xem Dàn ý & Đồ thị", "View outline & graph")}
            </AppLink>
            <SecondaryInfoButton
              label={t("Chi tiết cấu trúc & công cụ", "Structure detail & tools")}
              badge={issueCount > 0 ? t(`${issueCount} mục cần xem`, `${issueCount} to review`) : undefined}
              onClick={() => setDetailOpen(true)}
            />
          </div>
        </div>
      </section>

      <section className="mt-4">
        <article className="rounded-lg border border-border bg-card p-4 sm:p-5">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[.14em] text-foreground">
              <span className="h-2 w-2 rounded-full bg-primary" />
              {t("Trọng tâm sáng tác hiện tại", "Current writing focus")}
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[.06em] text-muted-foreground">{t("Bản nháp", "Draft")}</span>
          </header>

          <div className="pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="xianxia-literary text-xl font-medium tracking-[-.02em] text-foreground sm:text-2xl">
                  {t("Chương", "Chapter")} {nextChapter}: {nextTitle}
                </h3>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[.08em] text-muted-foreground">
                  {t("Kế hoạch hiện hành", "Current plan")} · {data.story.plan.status}
                </p>
              </div>
              <span className="rounded border border-jade/20 bg-jade/[.07] px-2 py-1 font-mono text-[11px] uppercase tracking-[.08em] text-jade">{t("Đang viết dở", "In progress")}</span>
            </div>

            <div className="mt-5 border-l-2 border-primary bg-background p-4">
              <div className="font-mono text-[10px] uppercase tracking-[.14em] text-primary">{t("Ý định chương", "Chapter intent")}</div>
              <p className="xianxia-literary mt-2 text-sm italic leading-7 text-foreground/80">
                {data.story.plan.purpose || data.story.plan.ending || t(
                  "Chưa có mô tả kế hoạch cho chương này. Bản thảo vẫn có thể tiếp tục mà không bị chặn.",
                  "No chapter-plan description is available. The manuscript may still continue without a gate.",
                )}
              </p>
            </div>

          </div>
        </article>
      </section>
      <SecondaryInfoDrawer
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={t("Chi tiết cấu trúc & công cụ", "Structure detail & tools")}
        description={t("Tiến độ chi tiết, điểm chốt tác giả, các trụ cột sáng tác và công cụ chuyên sâu.", "Detailed progress, author checkpoint, creation pillars and deep tools.")}
        wide
      >
        <div className="grid gap-5">
            <div className="mt-5 grid grid-cols-2 gap-3">
              <OverviewMeter
                label={t("Tiến độ mạch chính", "Story progress")}
                value={`${chapterProgress}%`}
                detail={`${data.story.lastCompletedChapter}/${data.story.maxPlannedChapter || "—"} ${t("chương", "chapters")}`}
                tone="amber"
                progress={chapterProgress}
              />
              <OverviewMeter
                label={t("Kiểm soát cấu trúc", "Structure control")}
                value={issueCount === 0 ? "100%" : data.structureHealth.status.toUpperCase()}
                detail={issueCount === 0 ? t("Không có cảnh báo", "No structure warnings") : t(`${issueCount} mục cần xem`, `${issueCount} items need review`)}
                tone={issueCount === 0 ? "jade" : "amber"}
                progress={issueCount === 0 ? 100 : Math.max(12, 100 - issueCount * 8)}
              />
            </div>

            <div className="mt-5 rounded border border-border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[.13em] text-primary">● {t("Điểm chốt tác giả", "Author checkpoint")}</span>
                <span className="font-mono text-[10px] uppercase text-muted-foreground">{issueCount} {t("ưu tiên", "items")}</span>
              </div>
              <p className="mt-3 text-xs leading-6 text-muted-foreground">
                {checkpoint || (issueCount === 0
                  ? t("Cấu trúc hiện tại không có xung đột mức cao. Tác giả có thể tiếp tục chương kế tiếp.", "The current structure has no high-severity conflict. The author can continue the next chapter.")
                  : t("Có dữ liệu cần tác giả đối soát trước khi chốt mạch truyện tiếp theo.", "Some data needs author review before the next story checkpoint is settled."))}
              </p>
              <AppLink href={projectDestinationHref(projectId, "quality", "audit")} className="mt-3 inline-flex items-center gap-1.5 text-xs text-primary hover:text-foreground">
                {t("Đối soát ngay", "Review now")}<ArrowRight className="h-3.5 w-3.5" />
              </AppLink>
            </div>
          </div>
        <aside className="rounded-lg border border-border bg-card p-4 sm:p-6 lg:col-span-5">
          <header className="flex items-center justify-between gap-3 border-b border-border pb-4">
            <span className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[.14em] text-foreground">
              <span className="h-2 w-2 rounded-full bg-jade" />{t("Trạng thái các trụ cột sáng tác", "Creation pillars")}
            </span>
            <span className="font-mono text-[10px] uppercase text-muted-foreground">4 {t("trụ cột", "pillars")}</span>
          </header>

          <div className="mt-4 grid grid-cols-2 gap-2.5 lg:mt-0 lg:block lg:divide-y lg:divide-border">
            <Pillar
              index="01"
              label={t("Lập kế hoạch", "Plan")}
              title={t("Đồ thị chương & mạch ngầm", "Chapter graph & story spine")}
              detail={`${data.storyGraph.counts.outlineNodes} ${t("nút dàn ý", "outline nodes")}`}
              href={projectDestinationHref(projectId, "plan", "outline")}
              tone="amber"
            />
            <Pillar
              index="02"
              label={t("Thế giới quan", "Context")}
              title={t("Ngọc Giản & Canon", "Canon & knowledge")}
              detail={`${data.source.fileCount} ${t("tệp nguồn", "source files")}`}
              href={projectDestinationHref(projectId, "bible", "canon")}
              tone="jade"
            />
            <Pillar
              index="03"
              label={t("Thẩm định", "Review")}
              title={t("Đề xuất & bản thô", "Proposals & raw drafts")}
              detail={`${reviewCount} ${t("bản thô", "raw drafts")}`}
              href={projectDestinationHref(projectId, "review", "gpt")}
              tone="amber"
            />
            <Pillar
              index="04"
              label={t("Lưu trữ", "Storage")}
              title={t("Cục bộ và Đám mây", "Local & Cloud")}
              detail={cloudSyncLabel}
              href={projectDestinationHref(projectId, "source-sync")}
              tone="jade"
            />
          </div>
        </aside>

      <footer className="border-t border-border pt-5">
        <div className="mb-3 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground lg:mb-0">{t("Công cụ chuyên sâu", "Deep tools")}</div>
        <div className="grid grid-cols-2 gap-2 lg:mt-3 lg:flex lg:flex-wrap lg:gap-x-6 lg:gap-y-2">
          <ToolLink href={projectDestinationHref(projectId, "quality", "audit")} icon={<ShieldCheck />} label={t("Kiểm tra dữ liệu", "Quality audit")} detail={data.structureHealth.status} />
          <ToolLink href={projectDestinationHref(projectId, "bible", "canon")} icon={<BookOpenText />} label={t("Quản lý nguồn", "Manage context")} detail={`${data.source.sectionCount} ${t("phân đoạn", "sections")}`} />
          <ToolLink href={projectDestinationHref(projectId, "review", "gpt")} icon={<FileCheck2 />} label={t("Duyệt bản thảo", "Review drafts")} detail={`${reviewCount} Raw`} />
          <ToolLink href={projectDestinationHref(projectId, "source-sync")} icon={<CloudCog />} label={t("Nguồn và đồng bộ", "Source & Sync")} detail={cloudSyncLabel} />
          <ToolLink href={projectDestinationHref(projectId, "settings")} icon={<SlidersHorizontal />} label={t("Cài đặt dự án", "Project settings")} detail={t("Tác nghiệp", "Operations")} />
        </div>
      </footer>
      </SecondaryInfoDrawer>
    </div>
  );
}

function OverviewMeter({
  label,
  value,
  detail,
  tone,
  progress,
}: {
  label: string;
  value: string;
  detail: string;
  tone: "jade" | "amber";
  progress: number;
}) {
  return (
    <div className="rounded border border-border bg-background p-3 sm:p-4">
      <div className="font-mono text-[10px] uppercase tracking-[.12em] text-muted-foreground">{label}</div>
      <div className="mt-2 flex flex-wrap items-baseline gap-2">
        <strong className={`text-xl sm:text-2xl ${tone === "jade" ? "text-jade" : "text-primary"}`}>{value}</strong>
        <span className="text-[11px] text-muted-foreground sm:text-xs">{detail}</span>
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-accent">
        <span className={`block h-full ${tone === "jade" ? "bg-jade" : "bg-primary"}`} style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
      </div>
    </div>
  );
}

function Pillar({
  index,
  label,
  title,
  detail,
  href,
  tone,
}: {
  index: string;
  label: string;
  title: string;
  detail: string;
  href: string;
  tone: "jade" | "amber";
}) {
  return (
    <AppLink href={href} className="group flex min-h-28 flex-col rounded-lg border border-border bg-card p-3 lg:min-h-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:py-4">
      <div className={`font-mono text-[10px] uppercase tracking-[.13em] ${tone === "jade" ? "text-jade" : "text-primary"}`}>{index} · {label}</div>
      <div className="mt-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="xianxia-literary text-sm font-medium text-foreground group-hover:text-primary">{title}</div>
          <div className="mt-1 line-clamp-2 text-[11px] leading-5 text-muted-foreground lg:text-xs">{detail}</div>
        </div>
        <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
      </div>
    </AppLink>
  );
}

function ToolLink({ href, icon, label, detail }: { href: string; icon: ReactNode; label: string; detail: string }) {
  return (
    <AppLink href={href} className="group flex min-h-14 items-center gap-2.5 rounded-lg bg-card p-3 text-muted-foreground hover:text-foreground lg:min-h-0 lg:bg-transparent lg:p-0">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-accent text-jade lg:hidden">{icon}</span>
      <span className="min-w-0">
        <strong className="block truncate text-xs font-medium text-foreground lg:inline lg:font-normal lg:text-muted-foreground lg:group-hover:text-foreground">{label}</strong>
        <small className="mt-0.5 block truncate font-mono text-[10px] uppercase text-muted-foreground lg:hidden">{detail}</small>
      </span>
    </AppLink>
  );
}
