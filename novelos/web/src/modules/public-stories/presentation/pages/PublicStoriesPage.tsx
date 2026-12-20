import { PublicReaderShell } from "@/modules/public-stories/presentation/components/PublicReaderShell";
import { PublicStoryCard } from "@/modules/public-stories/presentation/components/PublicStoryCard";
import { usePublicStoriesPageData } from "@/modules/public-stories/presentation/hooks/usePublicStoriesPageData";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function PublicStoriesPage() {
  const { t } = useUiLanguage();
  const query = usePublicStoriesPageData();

  return (
    <PublicReaderShell>
      <main>
        <section className="border-b border-border/70 bg-[radial-gradient(circle_at_50%_0%,var(--cinematic-haze),transparent_58%)]">
          <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-amber-ink">{t("NovelOS · Thư viện công khai", "NovelOS · Public library")}</p>
            <h1 className="mt-4 font-serif text-4xl font-medium leading-tight text-foreground sm:text-5xl">{t("Thư viện thế giới sống", "Living Worlds Library")}</h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">{t("Những tác phẩm được chính tác giả mở ra cho độc giả.", "Works their authors have chosen to share with readers.")}</p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mb-8 flex items-end justify-between gap-4 border-b border-border/70 pb-5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-jade">{t("DANH SÁCH TRUYỆN", "STORY CATALOG")}</div>
              <h2 className="mt-2 font-serif text-2xl text-foreground sm:text-3xl">{t("Những thế giới đang mở", "Worlds open to readers")}</h2>
            </div>
            {query.data ? <span className="text-xs text-muted-foreground">{query.data.length} {t("tác phẩm", "works")}</span> : null}
          </div>

          {query.isLoading ? <StoryGridLoading /> : null}
          {query.isError ? <PublicState title={t("Không tải được thư viện", "Unable to load the library")} detail={query.error instanceof Error ? query.error.message : t("Vui lòng thử lại.", "Please try again.")} /> : null}
          {query.data?.length === 0 ? <PublicState title={t("Chưa có truyện công khai", "No published stories yet")} detail={t("Khi tác giả công khai truyện trong NovelOS, tác phẩm sẽ xuất hiện tại đây.", "Stories appear here when their authors publish them in NovelOS.")} /> : null}
          {query.data?.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {query.data.map((story) => <PublicStoryCard key={story.id} story={story} />)}
            </div>
          ) : null}
        </section>
      </main>
    </PublicReaderShell>
  );
}

function StoryGridLoading() {
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="overflow-hidden rounded-sm border border-border/70 bg-card"><div className="aspect-[4/5] animate-pulse bg-panel" /><div className="space-y-3 p-5"><div className="h-3 w-20 animate-pulse bg-foreground/10" /><div className="h-6 w-3/4 animate-pulse bg-foreground/10" /><div className="h-14 animate-pulse bg-foreground/10" /></div></div>)}</div>;
}

function PublicState({ title, detail }: { title: string; detail: string }) {
  return <div className="rounded-sm border border-dashed border-border/70 bg-card px-6 py-14 text-center"><h3 className="font-serif text-xl text-foreground">{title}</h3><p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{detail}</p></div>;
}
