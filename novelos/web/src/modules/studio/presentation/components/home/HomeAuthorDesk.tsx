import { ArrowRight, BookOpenText, Check, FolderPlus, GitBranch, Inbox, Lightbulb, PenLine, Send } from "lucide-react";
import type { ReactNode } from "react";
import type { StoryReviewListItem } from "@/modules/reviews/domain/review.types";
import type { ProjectListItem } from "@/modules/studio/presentation/hooks/useProjects";
import type { HomeRecordCounts } from "@/modules/studio/presentation/components/home/useHomeProjectSignals";
import type { HomeStoryProgress } from "@/modules/studio/api/home-progress.api";
import { statusLabel } from "@/modules/studio/presentation/utils/studio-formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiNumber } from "@/shared/i18n/formatters";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { AppLink } from "@/shared/presentation/AppLink";

export type HomeDeskLinks = { write: string; plan: string; review: string; publish: string; context: string; ideas: string; overview: string };

const panel = "rounded-lg border border-border bg-card";

function Badge({ children, tone = "jade" }: { children: ReactNode; tone?: "jade" | "amber" | "info" | "muted" }) {
  const color = tone === "jade" ? "border-jade/25 bg-jade/10 text-jade" : tone === "amber" ? "border-amber-ink/30 bg-amber-ink/10 text-amber-ink" : tone === "info" ? "border-info/25 bg-info/10 text-info" : "border-border bg-background text-muted-foreground";
  return <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums ${color}`}>{children}</span>;
}

/** Hero card: one primary action chosen from real signals (pending reviews first, otherwise continue writing). */
export function HomeNextStepCard({ featured, links, pending, progress }: { featured: ProjectListItem; links: HomeDeskLinks; pending: StoryReviewListItem[] | null; progress?: HomeStoryProgress | null }) {
  const { language, t } = useUiLanguage();
  const reviewCount = pending?.length ?? 0;
  const outlineOpen = Boolean(progress && (!progress.outline || !progress.outline.readyForChapterMap) && progress.chapterCount === 0 && progress.approvedChapterCount === 0);
  const primary = reviewCount > 0
    ? { href: links.review, label: t(`Duyệt ${reviewCount} đề xuất`, `Review ${reviewCount} proposal${reviewCount > 1 ? "s" : ""}`), Icon: Inbox }
    : outlineOpen
      ? { href: links.plan, label: progress?.outline ? t(`Tiếp tục dàn ý L${progress.outline.depth + 1}`, `Continue outline L${progress.outline.depth + 1}`) : t("Bắt đầu dàn ý", "Start the outline"), Icon: GitBranch }
      : { href: links.write, label: t("Tiếp tục viết", "Continue writing"), Icon: PenLine };
  return (
    <section className={`${panel} author-card flex flex-col gap-3 border-jade/30 p-4 sm:gap-4 sm:p-7`} aria-labelledby="home-next-step">
      <div className="font-mono text-xs text-muted-foreground">
        {featured.source === "cloud" ? "Cloud" : t("Cục bộ", "Local")} · {statusLabel(featured.status, language)}
      </div>
      <div>
        <h3 id="home-next-step" className="xianxia-literary truncate text-xl font-medium leading-tight text-foreground [font-variant-numeric:lining-nums] sm:text-[28px]">{featured.name}</h3>
        <p className="mt-1 line-clamp-2 max-w-xl text-[13px] leading-5 text-muted-foreground sm:mt-2 sm:text-sm sm:leading-6">
          {reviewCount > 0
            ? t("AI đã gửi đề xuất; bản thảo chỉ thay đổi khi bạn duyệt.", "AI has sent proposals; the manuscript only changes after you approve.")
            : t("Mở lại đúng chỗ đang làm: dàn ý, bản thảo và Tàng Thư Các nằm cùng một dự án.", "Pick up where you left off: outline, manuscript and the Library Pavilion live in one project.")}
        </p>
      </div>
      {progress ? <HomeOutlineStepper progress={progress} /> : null}
      {/* Quick actions: primary full width, two secondary side by side on
          mobile (not three stacked rows eating the first screen). */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <AppLink href={primary.href} className="xianxia-primary-action col-span-2 inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm font-semibold sm:col-auto">
          <primary.Icon className="h-4 w-4 shrink-0" /><span className="truncate">{primary.label}</span><ArrowRight className="h-4 w-4 shrink-0" />
        </AppLink>
        <AppLink href={links.plan} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded border border-border px-2 text-[13px] font-medium text-foreground hover:border-jade/40 sm:gap-2 sm:px-4 sm:text-sm">
          <GitBranch className="h-4 w-4 shrink-0" /><span className="truncate">{t("Dàn ý & phân cảnh", "Outline & scenes")}</span>
        </AppLink>
        <AppLink href={links.context} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded border border-border px-2 text-[13px] font-medium text-foreground hover:border-jade/40 sm:gap-2 sm:px-4 sm:text-sm">
          <BookOpenText className="h-4 w-4 shrink-0" /><span className="truncate">{t("Tàng Thư Các", "Canon")}</span>
        </AppLink>
      </div>
    </section>
  );
}

/** CURRENT outline → chapter map → chapters → approved, from GET /projects/:id/story-progress. */
function HomeOutlineStepper({ progress }: { progress: HomeStoryProgress }) {
  const { t } = useUiLanguage();
  const outline = progress.outline;
  // Approved chapters are chapters too: never report "no chapters" while
  // the approved count is non-zero, whatever the total count says.
  const chapterCount = Math.max(progress.chapterCount, progress.approvedChapterCount);
  const steps = [
    {
      title: outline ? t(`Dàn ý L${outline.depth}`, `Outline L${outline.depth}`) : t("Dàn ý", "Outline"),
      note: outline ? (localizeUiEnum(outline.status, t)) : t("Chưa có", "Not started"),
      state: outline ? "done" : "now",
    },
    {
      title: outline ? t(`Mở L${outline.depth + 1}`, `Open L${outline.depth + 1}`) : t("Làm rõ nhánh", "Resolve branches"),
      note: outline?.readyForChapterMap ? t("Đủ để dựng danh sách chương", "Ready for the chapter list") : outline ? t(`${outline.gapCount} chỗ cần làm rõ`, `${outline.gapCount} gap${outline.gapCount === 1 ? "" : "s"} to resolve`) : "—",
      state: !outline ? "todo" : outline.readyForChapterMap ? "done" : "now",
    },
    {
      title: t("Danh sách chương", "Chapter list"),
      note: progress.chapterMapCount ? t(`${progress.chapterMapCount} chương trong danh sách`, `${progress.chapterMapCount} listed`) : chapterCount ? t(`${chapterCount} chương`, `${chapterCount} chapters`) : t("Chưa mở", "Not opened"),
      state: progress.chapterMapCount || chapterCount ? "done" : outline?.readyForChapterMap ? "now" : "todo",
    },
    {
      title: t("Viết chương", "Write chapters"),
      note: chapterCount ? t(`${chapterCount} chương · ${progress.approvedChapterCount} đã duyệt`, `${chapterCount} chapters · ${progress.approvedChapterCount} approved`) : t("Chưa có chương", "No chapters yet"),
      state: chapterCount ? "now" : "todo",
    },
  ] as const;
  return (
    <ol className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label={t("Tiến độ hiện tại", "Current progress")}>
      {steps.map((step) => (
        <li key={step.title} className={`min-w-0 rounded-md border p-2.5 sm:p-3 ${step.state === "now" ? "border-amber-ink/45 bg-amber-ink/10" : "border-border bg-background/40"}`}>
          <div className={`flex items-center gap-1.5 text-xs font-semibold ${step.state === "todo" ? "text-muted-foreground" : "text-foreground"}`}>
            {step.state === "done" ? <Check className="h-3.5 w-3.5 text-jade" /> : <span className={`h-2 w-2 rounded-full ${step.state === "now" ? "bg-amber-ink" : "bg-muted-foreground/50"}`} />}
            {step.title}
          </div>
          <div className={`mt-0.5 truncate font-mono text-[11px] sm:mt-1 ${step.state === "now" ? "text-amber-ink" : step.state === "done" ? "text-jade" : "text-muted-foreground"}`}>{step.note}</div>
        </li>
      ))}
    </ol>
  );
}

/** Knowledge snapshot from Cloud record stats (counts only, never story content). */
export function HomeKnowledgeCard({ counts, loading, contextHref, isCloud }: { counts: HomeRecordCounts | null; loading: boolean; contextHref: string; isCloud: boolean }) {
  const { language, t } = useUiLanguage();
  const items: Array<[string, number | undefined]> = [
    [t("Tài liệu", "Documents"), counts?.documents],
    [t("Thực thể", "Entities"), counts?.entities],
    [t("Ý tưởng", "Ideas"), counts?.ideas],
    [t("Mô-típ", "Motifs"), counts?.motifs],
  ];
  return (
    <section className={`${panel} flex flex-col gap-3 bg-panel p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><BookOpenText className="h-4 w-4 text-amber-ink" />{t("Tàng Thư Các · tri thức", "Canon · knowledge")}</h3>
        <AppLink href={contextHref} className="text-xs text-muted-foreground transition-colors hover:text-foreground">{t("Mở", "Open")}</AppLink>
      </div>
      {isCloud ? (
        <div className="grid grid-cols-2 gap-2">
          {items.map(([label, value]) => (
            <div key={label} className="rounded-md border border-border bg-background/40 p-3">
              <div className="text-2xl font-semibold tabular-nums text-foreground">{loading ? "…" : value === undefined ? "—" : formatUiNumber(value, language)}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm leading-6 text-muted-foreground">{t("Dự án cục bộ: số liệu nằm trong trang tổng quan của dự án.", "Local project: counts are on the project overview.")}</p>
      )}
      <p className="text-[11px] leading-5 text-muted-foreground">{t("Chỉ đếm bản ghi; nội dung truyện không rời dự án.", "Counts only; story content never leaves the project.")}</p>
    </section>
  );
}

/** Plan → Write → Review → Publish as four equal, tappable stages; the stage needing attention is highlighted. */
export function HomePipeline({ links, reviewCount }: { links: HomeDeskLinks; reviewCount: number | null }) {
  const { t } = useUiLanguage();
  const stages = [
    { href: links.plan, title: t("Dàn ý", "Outline"), note: t("Kế hoạch & phân cảnh", "Plan & scenes"), Icon: GitBranch, tone: "text-info" },
    { href: links.write, title: t("Viết", "Write"), note: t("Bản thảo đang viết", "Manuscript in progress"), Icon: PenLine, tone: "text-jade" },
    { href: links.review, title: t("Duyệt", "Review"), note: reviewCount === null ? t("Hộp duyệt", "Review inbox") : reviewCount > 0 ? t(`${reviewCount} đề xuất chờ`, `${reviewCount} waiting`) : t("Không có đề xuất chờ", "Nothing waiting"), Icon: Inbox, tone: "text-amber-ink", hot: Boolean(reviewCount) },
    { href: links.publish, title: t("Phát hành", "Publish"), note: t("Bản độc giả đọc", "Reader version"), Icon: Send, tone: "text-muted-foreground" },
  ];
  return (
    <nav className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4" aria-label={t("Quy trình sáng tác", "Writing workflow")}>
      {stages.map(({ href, title, note, Icon, tone, hot }, index) => (
        <AppLink key={title} href={href} className={`${panel} group flex min-h-[72px] items-center gap-3 p-3 hover:border-jade/40 sm:p-4 ${hot ? "border-amber-ink/45" : ""}`}>
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-md bg-background ${tone}`}><Icon className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground">{index + 1}. {title}</span>
            <span className="block break-words text-xs leading-snug text-muted-foreground">{note}</span>
          </span>
          <ArrowRight className="hidden h-4 w-4 text-muted-foreground group-hover:text-jade sm:block" />
        </AppLink>
      ))}
    </nav>
  );
}

/** Top pending reviews or a clear empty state; approval itself stays in the review page. */
export function HomeReviewInbox({ pending, loading, reviewHref }: { pending: StoryReviewListItem[] | null; loading: boolean; reviewHref: string }) {
  const { t } = useUiLanguage();
  const rows = (pending ?? []).slice(0, 3);
  return (
    <section className={`${panel} flex flex-col`}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-foreground">{t("Hộp duyệt", "Review inbox")}</h3>
        {pending ? <Badge tone={pending.length ? "amber" : "muted"}>{t(`${pending.length} chờ`, `${pending.length} waiting`)}</Badge> : null}
      </header>
      {loading ? <p className="px-4 py-5 text-sm text-muted-foreground">{t("Đang tải…", "Loading…")}</p> : rows.length ? rows.map((row) => (
        <AppLink key={row.id} href={reviewHref} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 hover:bg-background/40">
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-ink" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{row.title}</span>
            {row.summary ? <span className="block truncate text-xs text-muted-foreground">{row.summary}</span> : null}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </AppLink>
      )) : (
        <div className="m-3 flex items-start gap-2.5 rounded-md bg-background/40 p-3 sm:m-4 sm:gap-3 sm:p-4">
          <Check className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
          <div>
            <p className="text-sm font-medium text-foreground">{t("Không có gì cần duyệt", "Nothing to review")}</p>
            <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground sm:mt-1">{t("Đề xuất AI và cập nhật Tàng Thư Các sẽ hiện ở đây. Quyết định luôn thuộc về bạn.", "AI proposals and Library Pavilion updates appear here. Decisions stay with you.")}</p>
          </div>
        </div>
      )}
    </section>
  );
}

/** Up to four projects plus a create tile; Local and Cloud are labelled, never merged. */
export function HomeProjectShelf({ projects, featuredId, ideasHref }: { projects: ProjectListItem[]; featuredId: string; ideasHref: string }) {
  const { language, t } = useUiLanguage();
  return (
    <section className={`${panel} flex flex-col gap-2 p-4`}>
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{t("Dự án", "Projects")}</h3>
        <AppLink href="/projects" className="text-xs text-muted-foreground transition-colors hover:text-foreground">{t("Tất cả", "All")} ({projects.length})</AppLink>
      </header>
      {projects.slice(0, 4).map((project) => (
        <AppLink key={`${project.source}:${project.id}`} href={project.href} className="flex items-center gap-3 rounded-md bg-background/40 p-3 hover:bg-background/70">
          <span className={`h-8 w-1 shrink-0 rounded-full ${project.id === featuredId ? "bg-jade" : "bg-info/60"}`} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{project.name}</span>
            <span className="block text-xs text-muted-foreground">{project.id === featuredId ? t("Đang mở", "Open now") : statusLabel(project.status, language)} · {project.source === "cloud" ? "Cloud" : t("Cục bộ", "Local")}</span>
          </span>
        </AppLink>
      ))}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <AppLink href="/workspace-sync" className="flex min-h-10 items-center justify-center gap-2 rounded-md border border-border px-2 text-xs font-medium text-foreground transition-colors hover:border-jade/40"><FolderPlus className="h-4 w-4" />{t("Dự án mới", "New project")}</AppLink>
        <AppLink href={ideasHref} className="flex min-h-10 items-center justify-center gap-2 rounded-md border border-border px-2 text-xs font-medium text-foreground hover:border-jade/40"><Lightbulb className="h-4 w-4" />{t("Ý tưởng", "Ideas")}</AppLink>
      </div>
    </section>
  );
}
