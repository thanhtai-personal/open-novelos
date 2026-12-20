import { Link } from "@tanstack/react-router";
import { normalizeAiUsagePercent } from "@/modules/public-stories/domain/ai-usage-percent.mjs";
import type { PublicStory } from "@/modules/public-stories/domain/public-story.types";
import type { ReadingProgress } from "@/modules/public-stories/domain/public-story.types";
import { AiGeneratedBadge } from "@/modules/public-stories/presentation/components/AiGeneratedBadge";
import { toIntlLocale } from "@/shared/i18n/locale-policy.mjs";
import { useUiLanguage, type UiLanguage } from "@/shared/i18n/ui-language";

export function StoryHero({ story, progress }: { story: PublicStory; progress: ReadingProgress | null | undefined }) {
  const { language, t } = useUiLanguage();
  const firstChapter = story.chapters[0];
  const progressChapter = progress
    ? story.chapters.find((chapter) => chapter.slug === progress.chapterSlug)
    : undefined;
  const target = progressChapter ?? firstChapter;
  const background = story.heroUrl || story.coverUrl;
  const author = story.penName || story.authorName;

  return (
    <section className="relative overflow-hidden border-b border-border/70">
      {background ? (
        <div className="absolute inset-0" aria-hidden="true">
          <img src={background} alt="" loading="eager" className="h-full w-full object-cover opacity-20 blur-[1px]" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/90 to-background/65" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/50" />
        </div>
      ) : null}
      <div className="relative mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-[220px_minmax(0,1fr)] md:py-20 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:px-8">
        <div className="mx-auto w-full max-w-[260px] md:mx-0">
          <div className="aspect-[2/3] overflow-hidden rounded-sm border border-amber-ink/30 bg-panel shadow-2xl">
            {story.coverUrl ? <img src={story.coverUrl} alt={`Bìa ${story.title}`} loading="eager" className="h-full w-full object-cover" /> : null}
          </div>
        </div>
        <div className="self-center">
          <div className="flex flex-wrap items-center gap-2">
            {story.genre ? <span className="rounded-sm border border-amber-ink/40 bg-amber-ink/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-amber-ink">{story.genre}</span> : null}
            <span className="rounded-sm border border-jade/30 bg-jade/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-jade">{t("CÔNG KHAI", "PUBLIC")}</span>
            {story.showAiGeneratedLabel ? <AiGeneratedBadge /> : null}
          </div>
          {story.showAiGeneratedLabel ? <AiUsageProgress value={story.aiUsagePercent} /> : null}
          <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-ink">{t("Tác phẩm công khai · NovelOS", "Published work · NovelOS")}</p>
          <h1 className="mt-3 max-w-4xl font-serif text-4xl font-medium leading-[1.08] text-foreground sm:text-5xl lg:text-6xl">{story.title}</h1>
          <p className="mt-4 text-sm text-muted-foreground">{t("Tác giả", "Author")} · <span className="text-foreground">{author}</span></p>
          {story.summary ? <p className="mt-6 max-w-3xl font-serif text-base leading-8 text-foreground sm:text-lg">{story.summary}</p> : null}
          <div className="mt-8 flex flex-wrap gap-3">
            {target ? (
              <Link to="/stories/$storySlug/chapters/$chapterSlug" params={{ storySlug: story.slug, chapterSlug: target.slug }} className="inline-flex min-h-11 items-center rounded-sm bg-amber-ink px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-amber-ink/90">
                {progressChapter ? t(`Đọc tiếp · Chương ${progressChapter.number}`, `Continue · Chapter ${progressChapter.number}`) : t("Bắt đầu đọc", "Start reading")}
              </Link>
            ) : (
              <span className="inline-flex min-h-11 items-center rounded-sm border border-border px-6 py-3 text-sm text-muted-foreground">{t("Chưa có chương công khai", "No published chapters yet")}</span>
            )}
            <a href="#chuong" className="inline-flex min-h-11 items-center rounded-sm border border-border bg-panel/80 px-6 py-3 text-sm text-foreground transition-colors hover:border-jade/50">{t("Danh sách chương ↓", "Chapter list ↓")}</a>
          </div>
          <dl className="mt-9 grid max-w-2xl grid-cols-2 gap-px overflow-hidden rounded-sm border border-border/70 bg-foreground/10 sm:grid-cols-3">
            <HeroMetric label={t("Chương công khai", "Published chapters")} value={String(story.chapters.length)} />
            <HeroMetric label={t("Chương đầu miễn phí", "Free opening chapters")} value={String(story.freeChapterCount)} />
            <HeroMetric label={t("Cập nhật", "Updated")} value={formatDate(story.updatedAt, language)} className="col-span-2 sm:col-span-1" />
          </dl>
        </div>
      </div>
    </section>
  );
}

function AiUsageProgress({ value }: { value: number }) {
  const { t } = useUiLanguage();
  const percent = normalizeAiUsagePercent(value);
  return (
    <div className="mt-3 max-w-sm rounded-sm border border-jade/20 bg-jade/10 px-3 py-2.5">
      <div className="flex items-center justify-between gap-4 text-[10px] uppercase tracking-[0.12em]">
        <span className="text-muted-foreground">{t("Tỷ lệ sử dụng AI · tác giả tự khai", "AI usage · author reported")}</span>
        <strong className="text-jade">{percent}%</strong>
      </div>
      <div role="progressbar" aria-label={t("Tỷ lệ sử dụng AI do tác giả tự khai", "Author-reported AI usage")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10">
        <div className="h-full rounded-full bg-jade" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function HeroMetric({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return <div className={`bg-card/85 px-4 py-3 ${className}`}><dt className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt><dd className="mt-1 font-serif text-sm text-foreground">{value}</dd></div>;
}

function formatDate(value: string, language: UiLanguage) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(toIntlLocale(language), { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}
