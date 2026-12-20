import { Link } from "@tanstack/react-router";
import type { PublicChapterSummary } from "@/modules/public-stories/domain/public-story.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ChapterList({ storySlug, chapters }: { storySlug: string; chapters: PublicChapterSummary[] }) {
  const { t } = useUiLanguage();
  return (
    <section id="chuong" className="scroll-mt-20 border-t border-border/70 py-16 sm:py-20">
      <SectionHeading eyebrow={t("MỤC LỤC", "CONTENTS")} title={t("Các chương đã công khai", "Published chapters")} detail={t(`${chapters.length} chương dành cho độc giả`, `${chapters.length} chapters available to readers`)} />
      {chapters.length ? (
        <div className="mt-8 border-y border-border/70">
          {chapters.map((chapter) => (
            <Link
              key={chapter.id}
              to="/stories/$storySlug/chapters/$chapterSlug"
              params={{ storySlug, chapterSlug: chapter.slug }}
              className="grid gap-2 border-b border-border/70 px-1 py-5 last:border-b-0 transition-colors hover:bg-foreground/5 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:items-center sm:gap-5 sm:px-4"
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-amber-ink">{t("Chương", "Chapter")} {chapter.number}</span>
              <span>
                <strong className="block font-serif text-base font-medium text-foreground">{chapter.title}</strong>
                {chapter.excerpt ? <small className="mt-1 line-clamp-1 block text-xs text-muted-foreground">{chapter.excerpt}</small> : null}
              </span>
              <span className="justify-self-start text-[10px] uppercase tracking-[0.12em] text-jade sm:justify-self-end">{chapter.accessType === "free" ? t("Đọc miễn phí", "Free to read") : `${chapter.priceCredit} credit`}</span>
            </Link>
          ))}
        </div>
      ) : (
        <PublicEmptyState>{t("Tác giả chưa công khai chương nào.", "The author has not published any chapters yet.")}</PublicEmptyState>
      )}
    </section>
  );
}

export function SectionHeading({ eyebrow, title, detail }: { eyebrow: string; title: string; detail?: string }) {
  return <header><div className="font-mono text-[10px] uppercase tracking-[0.2em] text-jade">{eyebrow}</div><div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><h2 className="font-serif text-2xl font-medium text-foreground sm:text-3xl">{title}</h2>{detail ? <p className="text-xs text-muted-foreground">{detail}</p> : null}</div></header>;
}

export function PublicEmptyState({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 rounded-sm border border-dashed border-border/70 bg-card px-5 py-8 text-center text-sm text-muted-foreground">{children}</div>;
}
