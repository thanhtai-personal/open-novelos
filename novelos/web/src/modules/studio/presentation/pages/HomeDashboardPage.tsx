import { ArrowRight, FolderPlus } from "lucide-react";
import { useState } from "react";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { HomeAdminDesk } from "@/modules/studio/presentation/components/home/HomeAdminDesk";
import {
  HomeKnowledgeCard,
  HomeNextStepCard,
  HomePipeline,
  HomeProjectShelf,
  HomeReviewInbox,
  type HomeDeskLinks,
} from "@/modules/studio/presentation/components/home/HomeAuthorDesk";
import { useHomeProjectSignals } from "@/modules/studio/presentation/components/home/useHomeProjectSignals";
import { useProjects } from "@/modules/studio/presentation/hooks/useProjects";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { authorProjectActionHref, selectResumeProject } from "@/modules/studio/domain/author-project-navigation";
import { useLastOpenedProject } from "@/modules/studio/presentation/hooks/useLastOpenedProject";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";
import "@/modules/auth/presentation/pages/landing-stitch-fonts.css";

export function HomeDashboardPage() {
  const { projects, error, loading } = useProjects();
  const account = useWorkspaceAccount();
  const { t } = useUiLanguage();
  const isAdmin = account.user.role === "admin";
  const authorTitle = account.user.displayName?.trim() || t("tác giả", "author");
  const recentId = useLastOpenedProject(account.user.id);
  const featured = selectResumeProject(projects, recentId);
  const signals = useHomeProjectSignals(featured);
  const links: HomeDeskLinks = {
    write: featured ? authorProjectActionHref(featured, "write") : "/projects",
    plan: featured ? authorProjectActionHref(featured, "plan", "outline") : "/projects",
    review: featured ? authorProjectActionHref(featured, "review", "gpt") : "/projects",
    publish: featured ? authorProjectActionHref(featured, "publish") : "/projects",
    context: featured ? authorProjectActionHref(featured, "bible", "canon") : "/projects",
    ideas: featured ? authorProjectActionHref(featured, "plan", "ideas") : "/ideas",
    overview: featured ? authorProjectActionHref(featured, "overview") : "/projects",
  };
  const reviewCount = signals.pendingReviews?.length ?? 0;
  const [moreOpen, setMoreOpen] = useState(false);
  const headline = loading
    ? t("Đang mở bàn viết…", "Opening your desk…")
    : featured
      ? reviewCount > 0
        ? t(`${reviewCount} đề xuất đang chờ bạn quyết định`, `${reviewCount} proposal${reviewCount > 1 ? "s" : ""} waiting for your decision`)
        : signals.progress?.outline && !signals.progress.outline.readyForChapterMap && signals.progress.chapterCount === 0
          ? t(`Dàn ý L${signals.progress.outline.depth} đã có, bước tiếp là mở L${signals.progress.outline.depth + 1}`, `Outline L${signals.progress.outline.depth} is in place, next is L${signals.progress.outline.depth + 1}`)
          : t("Tiếp tục từ chỗ bạn đã dừng", "Pick up where you left off")
      : isAdmin
        ? t("Chưa có tác phẩm trong vai trò quản trị", "No project yet in the admin role")
        : t("Bắt đầu tác phẩm đầu tiên", "Start your first project");

  const stats: [string, string][] = [
    [String(reviewCount), t("Đề xuất chờ duyệt", "Proposals waiting")],
    [signals.progress ? String(Math.max(signals.progress.chapterCount, signals.progress.approvedChapterCount)) : "—", t("Chương", "Chapters")],
    [signals.progress ? String(signals.progress.approvedChapterCount) : "—", t("Chương đã duyệt", "Approved chapters")],
    [String(projects.length), t("Dự án", "Projects")],
  ];

  return (
    <WorkspaceShell
      active="home"
      title={t("Trang chủ", "Home")}
      description={t("Việc quan trọng nhất hôm nay", "The most important work today")}
    >
      <div className="home-dashboard mx-auto flex max-w-6xl flex-col gap-2.5 sm:gap-4">
        {/* Compact one-row header: title + Insights only, so the key-number
            grid below lands on the first mobile screen. "New project" lives
            in the Insights drawer footer (and the empty state), not here. */}
        <header className="flex items-start justify-between gap-2 sm:items-end sm:gap-3">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] text-muted-foreground sm:text-sm">
              {featured ? featured.name : authorTitle}
            </div>
            <h2 className="xianxia-literary mt-0.5 line-clamp-2 text-lg font-medium leading-snug tracking-[-.02em] text-foreground [font-variant-numeric:lining-nums] sm:mt-1 sm:text-[28px] sm:leading-tight">
              {headline}
            </h2>
          </div>
          <SecondaryInfoButton
            label="Insights"
            badge={reviewCount > 0 ? String(reviewCount) : undefined}
            onClick={() => setMoreOpen(true)}
          />
        </header>

        <InlineNotice show={Boolean(error)} tone="error" visibleClassName="">{error}</InlineNotice>

        {/* Key numbers first screen: 2x2 on mobile, one row on desktop.
            Always rendered (admin / no featured project included) so the
            numbers never hide below the admin desk or the next-step CTA. */}
        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={t("Số chính hôm nay", "Today's key numbers")}>
          {stats.map(([value, label]) => (
            <div key={label} className="min-w-0 rounded-md border border-border bg-card px-2.5 py-2 sm:p-3">
              <div className="text-lg font-semibold leading-6 tabular-nums text-foreground sm:text-2xl sm:leading-8">{loading && value === "0" ? "…" : value}</div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </section>

        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">{t("Đang tải không gian làm việc…", "Loading your workspace…")}</p>
        ) : null}

        {!loading && featured ? (
          <>
            <HomeNextStepCard featured={featured} links={links} pending={signals.pendingReviews} progress={signals.progress} />
            <HomeReviewInbox pending={signals.pendingReviews} loading={signals.reviewsLoading} reviewHref={links.review} />
          </>
        ) : null}

        {isAdmin ? <HomeAdminDesk /> : null}

        {!loading && !featured ? (
          <section className="rounded-lg border border-dashed border-jade/40 bg-card p-5">
            <h3 className="xianxia-literary text-xl font-medium text-foreground">
              {isAdmin ? t("Không gian viết của bạn đang trống", "Your writing space is empty") : t("Chưa có tác phẩm khả dụng", "No work is available")}
            </h3>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              {t("Tạo dự án Cloud hoặc Local; hai nguồn độc lập và chỉ đồng bộ khi bạn chủ động.", "Create a Cloud or Local project; the two stay independent and only sync when you choose.")}
            </p>
            <AppLink href="/workspace-sync" className="xianxia-primary-action mt-4 inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold">
              <FolderPlus className="h-4 w-4" />{t("Tạo dự án mới", "Create a new project")}<ArrowRight className="h-4 w-4" />
            </AppLink>
          </section>
        ) : null}

        {/* Insights drawer is always mounted: the trigger must never open
            an empty panel when there is no featured project. */}
        <SecondaryInfoDrawer
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title={t("Insights: tri thức, quy trình và dự án khác", "Insights: knowledge, workflow and other projects")}
          description={t("Số liệu phụ và lối tắt; việc chính hôm nay vẫn ở màn hình chính.", "Secondary counts and shortcuts; today's main work stays on the main screen.")}
        >
          <div className="grid gap-4">
            {featured ? (
              <>
                <HomeKnowledgeCard counts={signals.counts} loading={signals.countsLoading} contextHref={links.context} isCloud={featured.source === "cloud"} />
                <HomePipeline links={links} reviewCount={signals.pendingReviews ? reviewCount : null} />
                <HomeProjectShelf projects={projects} featuredId={featured.id} ideasHref={links.ideas} />
              </>
            ) : (
              <p className="text-sm leading-6 text-muted-foreground">
                {t("Chưa có tác phẩm đang tiếp tục nên chưa có số tri thức / quy trình. Tạo hoặc mở một dự án để xem Insights đầy đủ.", "No current work yet, so there are no knowledge / workflow numbers. Create or open a project for full Insights.")}
              </p>
            )}
            <footer className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <AppLink href="/workspace-sync" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-foreground hover:text-jade"><FolderPlus className="h-4 w-4" />{t("Dự án mới", "New project")}</AppLink>
              <AppLink href="/workspace-sync" className="inline-flex min-h-11 items-center hover:text-foreground">{t("Nguồn & đồng bộ", "Storage & sync")}</AppLink>
              <AppLink href="/guide" className="inline-flex min-h-11 items-center hover:text-foreground">{t("Quy trình sáng tác", "Writing workflow")}</AppLink>
              <AppLink href="/rules" className="inline-flex min-h-11 items-center hover:text-foreground">{t("Luật lệ sáng tác", "Writing rules")}</AppLink>
              <AppLink href="/settings/account" className="inline-flex min-h-11 items-center hover:text-foreground">{t("Cài đặt tài khoản", "Account settings")}</AppLink>
            </footer>
          </div>
        </SecondaryInfoDrawer>
      </div>
    </WorkspaceShell>
  );
}
