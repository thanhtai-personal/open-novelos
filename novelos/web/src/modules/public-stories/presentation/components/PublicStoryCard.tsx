import { Link } from "@tanstack/react-router";
import type { PublicStorySummary } from "@/modules/public-stories/domain/public-story.types";
import { AiGeneratedBadge } from "@/modules/public-stories/presentation/components/AiGeneratedBadge";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function PublicStoryCard({ story }: { story: PublicStorySummary }) {
  const { t } = useUiLanguage();
  const author = story.penName || story.authorName;
  return (
    <article className="group overflow-hidden rounded-sm border border-border/70 bg-card transition-colors hover:border-amber-ink/50">
      <Link to="/stories/$slug" params={{ slug: story.slug }} className="block">
        <div className="aspect-[4/5] overflow-hidden border-b border-border/70 bg-panel">
          {story.coverUrl ? (
            <img
              src={story.coverUrl}
              alt={`Bìa ${story.title}`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
            />
          ) : (
            <div className="h-full w-full bg-[linear-gradient(145deg,rgba(212,170,102,0.08),rgba(126,206,180,0.03),transparent)]" aria-hidden="true" />
          )}
        </div>
        <div className="p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {story.genre ? <span className="rounded-sm border border-amber-ink/30 px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-amber-ink">{story.genre}</span> : null}
            <span className="text-[10px] uppercase tracking-[0.12em] text-jade">{t("CÔNG KHAI", "PUBLIC")}</span>
            {story.showAiGeneratedLabel ? <AiGeneratedBadge /> : null}
          </div>
          <h2 className="font-serif text-xl font-medium leading-snug text-foreground">{story.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{author}</p>
          {story.summary ? <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted-foreground">{story.summary}</p> : null}
          <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-4 text-[11px] text-muted-foreground">
            <span>{story.publicChapterCount} {t("chương công khai", "published chapters")}</span>
            <span className="text-amber-ink">{t("Khám phá →", "Explore →")}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}
